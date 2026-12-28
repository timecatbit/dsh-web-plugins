/**
 * dsh-proxy host plugin: mounts the authenticated LAN reverse proxy on a
 * second port, forwarding the web app's loopback listener (127.0.0.1:3080 by
 * default) to the LAN with a web-based login gate. The harness deliberately
 * refuses `--host 0.0.0.0` for the web server itself — remote code execution
 * exposure — so this plugin is the sanctioned way to serve the surface beyond
 * loopback, with authentication in front.
 *
 * The plugin also mounts the `/dsh-proxy` generic Connection RPC channel:
 * `status` reads the running proxy, `update` persists a settings patch (target
 * upstream port, username, password) into `$DSH_HOME/dsh-proxy.json` and
 * restarts the forwarding service — the backend of the settings section.
 */
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
// Type-only: merges `ctx.webServer` into the Context type.
import type {} from '@deepseek-ai/dsh-host-webserver'
// Type-only: merges `ctx.connection` (host Connection RPC registry) and names
// the decoded-endpoint handler the channel registration accepts.
import type { ConnectionRpcHandler } from '@deepseek-ai/dsh-client-connection'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import { join } from 'node:path'
import { ProxyController } from './controller.ts'
import { RPC_CHANNEL, RPC_START_ENDPOINT, RPC_STATUS_ENDPOINT, RPC_STOP_ENDPOINT, RPC_UPDATE_ENDPOINT } from './contract.ts'

// Standalone API for scripts and smoke tests, exercised through the same
// bundled artifact the profile loads.
export { lanAddresses, startLanProxy } from './proxy.ts'
export type { LanProxyHandle, LanProxyOptions } from './proxy.ts'

/** Stable Cordis plugin name (the Loader entry and package name). */
export const name = '@timecatbit/dsh-passkey-proxy'

/** The launcher supplies the actual profile independently of the working directory. */
export const inject = ['webServer', 'connection', 'profileContext']

type LauncherProfile = { name: string; dir: string }

/** Plugin configuration, validated at load by the Loader. */
export interface Config {
  /** Interface the proxy binds; 0.0.0.0 exposes the LAN. */
  listenHost?: string
  /** Port the proxy listens on (must differ from the web app's port). */
  listenPort: number
  /** Upstream DSH bind host. */
  upstreamHost: string
  /** Upstream DSH port; 0 follows the web app's actual bound port. */
  upstreamPort: number
  /** Login / Basic Auth username; password login is enabled only when both it and `password` are set. */
  username: string
  /** Login / Basic Auth password; password login is enabled only when both it and `username` are set. */
  password: string
  /** Auto-attach the launch token only after the proxy authenticates the browser. */
  skipLaunchToken?: boolean
}

/** Configuration schema; deployment-varying bounds stay tunable from cordis.yml. */
export const Config: z<Partial<Config>, Config> = z.object({
  listenHost: z.string(),
  listenPort: z.natural().max(65535).default(3081),
  upstreamHost: z.string().default('127.0.0.1'),
  upstreamPort: z.natural().max(65535).default(0),
  username: z.string().default(''),
  password: z.string().default(''),
  /**
   * Auto-attach the DSH launch token to requests the upstream rejects with
   * 401, so a first-time LAN browser completes the token→cookie exchange
   * without being handed the token. The proxy never forwards an unauthenticated
   * browser to this exchange. Deployments can still retain the separate check.
   */
  skipLaunchToken: z.boolean(),
})

/**
 * The Connection host service's channel registrar.
 *
 * DSH 0.1.7 moved Connection's `webServer` dependency behind a nested
 * `ctx.inject(['webServer'], ...)`, so the service's own context no longer
 * resolves `webServer`. `ctx.connection.rpc.handle` derives the route owner
 * from exactly that context, then mounts the channel's physical route through
 * `owner.webServer` — which throws `cannot get property "webServer" without
 * inject` and aborts the whole plugin load.
 *
 * `HostConnectionService.register` takes the owning context explicitly, so
 * passing this plugin's own context (which injects `webServer`) mounts the
 * route on a context that can resolve it. The method is not part of the public
 * `HostConnectionHandle` face, hence the local shape.
 */
interface ConnectionChannelRegistrar {
  register(owner: Context, channel: string, handler: ConnectionRpcHandler): () => void
}

/**
 * Read the host's current launch token from the Connection service.
 *
 * `authenticatedUrl()` returns the app root with `?token=...` appended — the
 * same value `dsh web` prints at startup. Reading it here means nothing is
 * minted, guessed or cached: if DSH restarts and mints a new token, the next
 * proxy start picks up the new one.
 *
 * The call is made ON the service, never on a detached reference: the host
 * implementation reads `this.browserAuth` internally, so `const f = ctx
 * .connection.authenticatedUrl` followed by `f()` throws on an unbound `this`.
 *
 * DSH 0.2.3-alpha.1 moved the method off the Connection service: the token
 * provider now answers the WebServer's `webserver/entry-url` event instead
 * (the same event DSH's own Remote Connection settings use for "copy link").
 * Both are tried, old API first, so one build serves every DSH in range.
 *
 * @returns the token, or undefined when the service cannot supply one.
 */
function readLaunchToken(ctx: Context): string | undefined {
  const base = 'http://dsh-proxy.local/'
  // Only an entry for this exact root that carries exactly one non-empty token.
  const tokenOf = (raw: string): string | undefined => {
    const url = new URL(raw)
    if (url.origin !== new URL(base).origin || url.pathname !== '/') return undefined
    const tokens = url.searchParams.getAll('token')
    return tokens.length === 1 && tokens[0] !== '' ? tokens[0] : undefined
  }
  try {
    // Typed structurally because the published `connection` type predates the
    // method (it arrived with DSH's launch-token gate) and the peer dependency
    // is intentionally not pinned to the running harness version.
    const connection = ctx.connection as unknown as {
      authenticatedUrl?: (url: string) => string
    }
    const authenticatedUrl = connection.authenticatedUrl
    if (typeof authenticatedUrl === 'function') return tokenOf(authenticatedUrl.call(connection, base))
  } catch {
    // fall through to the newer API
  }
  // DSH >= 0.2.3-alpha.1: listeners append `{ label, url, open }` entries synchronously.
  const entries: { url: string }[] = []
  try {
    const emitter = ctx as unknown as { emit(thisArg: unknown, name: string, ...args: unknown[]): unknown }
    emitter.emit(ctx.webServer, 'webserver/entry-url', base, entries)
  } catch {
    // Since DSH 0.2.3-alpha.4 emit() runs every listener and only then throws
    // their errors as one AggregateError, so another plugin's failing listener
    // must not cost us the token its neighbour already appended.
  }
  for (const entry of entries) {
    try {
      const token = tokenOf(entry.url)
      if (token !== undefined) return token
    } catch {
      // not a URL: some other provider's entry
    }
  }
  return undefined // no provider: auto-login stays off
}

/**
 * Mount the proxy and the RPC channel as effects on this plugin's fiber:
 * unloading the plugin closes the listener, every upgraded socket, and the
 * channel.
 * @param ctx - host cordis context.
 * @param config - validated plugin configuration (schema defaults applied).
 */
export function apply(ctx: Context, config?: Config): void {
  const resolved = Config(config ?? {})
  const profile = (ctx as unknown as { profileContext?: LauncherProfile }).profileContext
  const desktop = profile?.name === 'desktop'
  const log = (level: 'info' | 'warn' | 'error', message: string): void => {
    ctx.logger[level](message)
  }
  /**
   * Read the launch token, but only once the harness is actually serving.
   *
   * The read is deferred to the proxy's first `start()` (and to any later
   * re-read from the settings page) because `apply` runs while the host is
   * still wiring its services — `ctx.connection` exists, but the webServer it
   * depends on has not bound its port yet. Deferring keeps the read on the
   * fully-initialised service.
   */
  const readToken = (): string | undefined => readLaunchToken(ctx)
  const controller = new ProxyController({
    base: {
      listenHost: resolved.listenHost ?? (desktop ? '127.0.0.1' : '0.0.0.0'),
      listenPort: resolved.listenPort,
      upstreamHost: desktop ? '127.0.0.1' : resolved.upstreamHost,
      upstreamPort: desktop ? (ctx.webServer.port ?? 0) : (resolved.upstreamPort || ctx.webServer.port || 3080),
      username: resolved.username,
      password: resolved.password,
      skipLaunchToken: resolved.skipLaunchToken ?? !desktop,
    },
    settingsFile: desktop ? join(profile.dir, 'dsh-proxy.json') : dshHomePath('dsh-proxy.json'),
    ...(desktop ? { readDesktopPort: () => ctx.webServer.port } : {}),
    log,
    readLaunchToken: readToken,
  })

  ctx.effect(
    async () => {
      await controller.start()
      return () => controller.stop()
    },
    'dsh-proxy.proxy',
  )

  const connection = ctx.connection as unknown as ConnectionChannelRegistrar

  ctx.effect(
    () => {
      const dispose = connection.register(ctx, RPC_CHANNEL, async (endpoint, payload) => {
        if (endpoint === RPC_STATUS_ENDPOINT) {
          return { ok: true, value: await controller.refreshStatus() }
        }
        if (endpoint === RPC_START_ENDPOINT) {
          const outcome = await controller.start()
          if (!outcome.ok) {
            // The listener did not bind (e.g. the port is taken): answer with
            // the real reason so the settings page reports it instead of
            // claiming the proxy started.
            return {
              ok: false,
              error: { code: 'bad-request', message: outcome.message, details: { issues: [] } },
            }
          }
          return { ok: true, value: await controller.refreshStatus() }
        }
        if (endpoint === RPC_STOP_ENDPOINT) {
          // Answered before the listener closes so the response survives
          // when the caller is connected through the proxy.
          return { ok: true, value: controller.stopDeferred() }
        }
        if (endpoint === RPC_UPDATE_ENDPOINT) {
          const outcome = await controller.update(payload, true)
          if (outcome.ok) return { ok: true, value: outcome.result }
          return {
            ok: false,
            error: { code: 'bad-request', message: outcome.message, details: { issues: [] } },
          }
        }
        return {
          ok: false,
          error: {
            code: 'bad-request',
            message: `unknown endpoint ${JSON.stringify(endpoint)}`,
            details: { issues: [] },
          },
        }
      })
      return () => void dispose()
    },
    'dsh-proxy.rpc',
  )
}
