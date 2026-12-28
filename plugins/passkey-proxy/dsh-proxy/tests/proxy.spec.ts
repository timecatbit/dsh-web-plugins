import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import http from 'node:http'
import zlib from 'node:zlib'
import type { AddressInfo } from 'node:net'
import WebSocket, { WebSocketServer } from 'ws'
import { startLanProxy, type LanProxyHandle } from '../src/proxy.ts'

const USER = 'admin'
const PASS = 's3cret'
const UPSTREAM_HTML =
  '<!doctype html><html><head><title>up</title></head><body>UPSTREAM_MARKER</body></html>'
const UPSTREAM_JS = 'const a=1;isLoopback:isLoopbackHostname(pageLocation.hostname),b=2;'

const basic = (username = USER, password = PASS): string =>
  `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`

/** Raw node HTTP GET that returns the exact wire bytes (no auto-decompression). */
function rawGet(path: string, extraHeaders: Record<string, string> = {}): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: world.proxyPort, path, headers: { 'accept-encoding': '', ...extraHeaders } },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (c: Buffer) => chunks.push(c))
        res.on('end', () =>
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }),
        )
      },
    )
    req.on('error', reject)
    req.end()
  })
}

interface World {
  upstreamPort: number
  proxy: LanProxyHandle
  proxyPort: number
  targetOrigin: string
  seen: { host?: string; origin?: string }
}

let world: World
let upstream: http.Server
let cleanup: (() => Promise<void>)[]

beforeEach(async () => {
  cleanup = []
  const seen: World['seen'] = {}

  upstream = http.createServer((req, res) => {
    const pathname = new URL(req.url ?? '/', 'http://up').pathname
    if (pathname === '/api/state') {
      seen.host = req.headers.host
      seen.origin = req.headers.origin
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: true }))
      return
    }
    if (pathname === '/favicon.svg') {
      res.writeHead(200, { 'content-type': 'image/svg+xml' })
      res.end('<svg xmlns="http://www.w3.org/2000/svg"/>')
      return
    }
    if (pathname === '/api/echo') {
      let body = ''
      req.on('data', (c: Buffer) => (body += c.toString('utf8')))
      req.on('end', () => {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ echoed: body, host: req.headers.host, origin: req.headers.origin }))
      })
      return
    }
    if (pathname === '/plugins/x/client.js') {
      const body = zlib.gzipSync(UPSTREAM_JS)
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'content-encoding': 'gzip', 'content-length': body.length })
      res.end(body)
      return
    }
    if (pathname === '/zipped') {
      const body = zlib.gzipSync(UPSTREAM_HTML)
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-encoding': 'gzip', 'content-length': body.length })
      res.end(body)
      return
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(UPSTREAM_HTML)
  })
  const wss = new WebSocketServer({ server: upstream })
  wss.on('connection', (socket) => {
    socket.on('message', (data) => socket.send(`echo:${String(data)}`))
  })

  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve))
  const upstreamPort = (upstream.address() as AddressInfo).port
  const proxy = startLanProxy({
    listenHost: '127.0.0.1',
    listenPort: 0,
    upstreamHost: '127.0.0.1',
    upstreamPort,
    username: USER,
    password: PASS,
  })
  const proxyPort = await proxy.ready
  world = { upstreamPort, proxy, proxyPort, targetOrigin: `http://127.0.0.1:${upstreamPort}`, seen }
  cleanup = [
    () => proxy.close(),
    () =>
      new Promise<void>((resolve) => {
        upstream.closeAllConnections()
        upstream.close(() => resolve())
      }),
  ]
})

afterEach(async () => {
  for (const dispose of cleanup.splice(0).reverse()) await dispose()
})

const base = (): string => `http://127.0.0.1:${world.proxyPort}`

describe('auth gate (native Basic Auth)', () => {
  it('challenges every unauthenticated request with Basic auth', async () => {
    const nav = await fetch(`${base()}/`, { redirect: 'manual', headers: { accept: 'text/html' } })
    expect(nav.status).toBe(401)
    expect(nav.headers.get('www-authenticate')).toMatch(/^Basic realm=/)

    const api = await fetch(`${base()}/api/state`, { redirect: 'manual' })
    expect(api.status).toBe(401)
    expect(api.headers.get('www-authenticate')).toMatch(/^Basic realm=/)
  })

  it('accepts a valid Basic Authorization header and serves the app', async () => {
    const res = await fetch(`${base()}/`, { headers: { authorization: basic() } })
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain('UPSTREAM_MARKER')
    expect(html).toBe(UPSTREAM_HTML)
  })

  it('rejects a wrong Basic header', async () => {
    const res = await fetch(`${base()}/`, {
      headers: { authorization: basic('admin', 'wrong'), accept: 'text/html' },
      redirect: 'manual',
    })
    expect(res.status).toBe(401)
    expect(res.headers.get('www-authenticate')).toMatch(/^Basic realm=/)
  })
})

describe('upstream header alignment', () => {
  it('rewrites Host and aligns Origin to the upstream loopback authority', async () => {
    // Simulate a LAN browser: the page origin differs from the upstream.
    const res = await fetch(`${base()}/api/state`, {
      headers: { authorization: basic(), origin: 'http://192.168.1.50:3081' },
    })
    expect(res.status).toBe(200)
    expect(world.seen.host).toBe(`127.0.0.1:${world.upstreamPort}`)
    expect(world.seen.origin).toBe(world.targetOrigin)
  })

  it('passes requests without an Origin header (non-browser clients)', async () => {
    const res = await fetch(`${base()}/api/state`, { headers: { authorization: basic() } })
    expect(res.status).toBe(200)
    expect(world.seen.host).toBe(`127.0.0.1:${world.upstreamPort}`)
  })

  it('forwards POST bodies unchanged', async () => {
    const res = await fetch(`${base()}/api/echo`, {
      method: 'POST',
      headers: { authorization: basic(), 'content-type': 'application/json' },
      body: JSON.stringify({ n: 42 }),
    })
    expect(res.status).toBe(200)
    const body = (await res.json()) as { echoed: string; host: string; origin: string }
    expect(JSON.parse(body.echoed)).toEqual({ n: 42 })
    expect(body.host).toBe(`127.0.0.1:${world.upstreamPort}`)
  })
})

describe('content handling', () => {
  it('serves public static files (manifest, favicon) without authentication', async () => {
    const manifest = await fetch(`${base()}/manifest.webmanifest`, { redirect: 'manual' })
    expect(manifest.status).toBe(200)
    const favicon = await fetch(`${base()}/favicon.svg`, { redirect: 'manual' })
    expect(favicon.status).toBe(200)
  })

  it('serves the home-screen and manifest icons without authentication', async () => {
    for (const path of ['/apple-touch-icon.png', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/favicon-dark.svg']) {
      const res = await fetch(`${base()}${path}`, { redirect: 'manual' })
      expect(res.status, path).toBe(200)
    }
    // Only those exact files: other images still need a login.
    const other = await fetch(`${base()}/apple-touch-icon.png.bak`, { redirect: 'manual' })
    expect(other.status).toBe(401)
  })

  it('lets Pocket UI home-screen icons through for reads only', async () => {
    for (const path of ['/home-screen/black/apple-touch-icon.png', '/home-screen/white/manifest.webmanifest']) {
      expect((await fetch(`${base()}${path}`, { redirect: 'manual' })).status, path).toBe(200)
      expect((await fetch(`${base()}${path}`, { method: 'HEAD', redirect: 'manual' })).status, path).toBe(200)
    }
    expect((await fetch(`${base()}/home-screen/black/x`, { method: 'POST', body: 'x', redirect: 'manual' })).status).toBe(401)
    expect((await fetch(`${base()}/home-screen`, { redirect: 'manual' })).status).toBe(401)
    expect((await fetch(`${base()}/home-screenx/a.png`, { redirect: 'manual' })).status).toBe(401)
  })

  it('passes pages and scripts through byte for byte, compression and length included', async () => {
    // DSH's client handles remote and plain-HTTP pages itself; nothing here may rewrite its bodies.
    for (const [path, body] of [['/zipped', UPSTREAM_HTML], ['/plugins/x/client.js', UPSTREAM_JS]] as const) {
      const res = await rawGet(path, { authorization: basic() })
      expect(res.status, path).toBe(200)
      expect(res.headers['content-encoding'], path).toBe('gzip')
      expect(res.body.equals(zlib.gzipSync(body)), path).toBe(true)
      expect(Number(res.headers['content-length']), path).toBe(res.body.length)
    }
  })
})

describe('websocket', () => {
  it('opens a socket with a Basic Authorization header and echoes messages', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${world.proxyPort}/api/events.mux`, {
      headers: { authorization: basic(), origin: 'http://192.168.1.50:3081' },
    })
    await new Promise<void>((resolve, reject) => {
      ws.once('open', resolve)
      ws.once('error', reject)
    })
    const reply = await new Promise<string>((resolve, reject) => {
      ws.once('message', (data) => resolve(String(data)))
      ws.send('ping')
      setTimeout(() => reject(new Error('no reply')), 5000)
    })
    expect(reply).toBe('echo:ping')
    ws.close()
  })

  it('rejects anonymous upgrades with 401 and a Basic challenge', async () => {
    const status = await new Promise<number>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${world.proxyPort}/api/events.mux`)
      ws.on('unexpected-response', (_req, res) => {
        resolve(res.statusCode ?? 0)
        ws.terminate()
      })
      ws.on('open', () => reject(new Error('should not open')))
      ws.on('error', () => { /* unexpected-response path */ })
    })
    expect(status).toBe(401)
  })
})

describe('launch-token auto-login (opt-in)', () => {
  const TOKEN = 'launch-token-abc123'

  /**
   * An upstream that mimics DSH 0.2.x: 401 unless the launch token is present
   * at exactly `GET /` (which mints a session cookie) or a cookie rides along.
   */
  async function gatedUpstream(): Promise<http.Server> {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://up')
      const token = url.searchParams.get('token')
      const cookie = req.headers.cookie ?? ''
      if (req.method === 'GET' && url.pathname === '/' && token === TOKEN) {
        res.writeHead(303, {
          location: './',
          'cache-control': 'no-store',
          'set-cookie': 'dsh-auth-ZGFzaA=v1.signed; Path=/; Max-Age=2592000',
        })
        res.end()
        return
      }
      if (cookie.startsWith('dsh-auth-')) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        res.end('<!doctype html><html><body>AUTHENTICATED</body></html>')
        return
      }
      res.writeHead(401, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('dsh web authentication required; reopen the URL printed by dsh web.\n')
    })
    cleanup.push(() =>
      new Promise<void>((resolve) => {
        server.closeAllConnections()
        server.close(() => resolve())
      }),
    )
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    return server
  }

  /** Start a proxy against the given upstream, registering it for teardown. */
  async function proxyFor(upstreamPort: number, launchToken?: string): Promise<number> {
    const proxy = startLanProxy({
      listenHost: '127.0.0.1',
      listenPort: 0,
      upstreamHost: '127.0.0.1',
      upstreamPort,
      username: USER,
      password: PASS,
      launchToken,
    })
    cleanup.splice(0, 0, () => proxy.close())
    return proxy.ready
  }

  it('is inert when no token is configured: the 401 reaches the client', async () => {
    const upstream = await gatedUpstream()
    const port = await proxyFor((upstream.address() as AddressInfo).port)
    const res = await fetch(`http://127.0.0.1:${port}/`, {
      headers: { authorization: basic() },
      redirect: 'manual',
    })
    expect(res.status).toBe(401)
    expect(await res.text()).toContain('dsh web authentication required')
  })

  it('completes the token exchange and hands the browser a session cookie', async () => {
    const upstream = await gatedUpstream()
    const port = await proxyFor((upstream.address() as AddressInfo).port, TOKEN)

    // First visit: no cookie, no token. The proxy appends the launch token, so
    // the upstream mints a cookie and 303s — the browser follows to `./`.
    const first = await fetch(`http://127.0.0.1:${port}/`, {
      headers: { authorization: basic() },
      redirect: 'manual',
    })
    expect(first.status).toBe(303)
    expect(first.headers.get('location')).toBe('./')
    const cookie = first.headers.get('set-cookie') ?? ''
    expect(cookie).toContain('dsh-auth-')
    expect(cookie).toContain('Max-Age=2592000')
    // The token must never be echoed back to the client.
    expect(first.url).not.toContain('token')

    // Second visit, replaying the minted cookie: served the app.
    const second = await fetch(`http://127.0.0.1:${port}/`, {
      headers: { authorization: basic(), cookie: cookie.split(';')[0] },
    })
    expect(second.status).toBe(200)
    expect(await second.text()).toContain('AUTHENTICATED')
  })

  it('probes a cookie-carrying request but adds no token when the upstream accepts it', async () => {
    const upstream = await gatedUpstream()
    let requests = 0
    upstream.removeAllListeners('request')
    upstream.on('request', (req, res) => {
      requests += 1
      if ((req.headers.cookie ?? '').startsWith('dsh-auth-')) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        res.end('<!doctype html><html><body>AUTHENTICATED</body></html>')
        return
      }
      res.writeHead(401, { 'content-type': 'text/plain' })
      res.end('unauthorized')
    })
    const port = await proxyFor((upstream.address() as AddressInfo).port, TOKEN)
    const res = await fetch(`http://127.0.0.1:${port}/`, {
      headers: { authorization: basic(), cookie: 'dsh-auth-ZGFzaA=v1.signed' },
    })
    expect(res.status).toBe(200)
    // A probe plus the client's own forwarded request. The probe is the point:
    // the upstream's answer, not the cookie's presence, decides whether a token
    // rides along — guessing from the header is what locked stale devices out.
    expect(requests).toBe(2)
  })

  it('forwards a non-GET request untouched (no token exchange)', async () => {
    const upstream = await gatedUpstream()
    const port = await proxyFor((upstream.address() as AddressInfo).port, TOKEN)
    // DSH only accepts the token at exactly GET /, so a POST would 401 twice;
    // the proxy must not try to make it work.
    const res = await fetch(`http://127.0.0.1:${port}/`, {
      method: 'POST',
      headers: { authorization: basic() },
      redirect: 'manual',
    })
    expect(res.status).toBe(401)
  })

  it('forwards normally when the upstream answers anything but 401', async () => {
    const upstream = await gatedUpstream()
    upstream.removeAllListeners('request')
    upstream.on('request', (_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><body>OPEN</body></html>')
    })
    const port = await proxyFor((upstream.address() as AddressInfo).port, TOKEN)
    const res = await fetch(`http://127.0.0.1:${port}/`, { headers: { authorization: basic() } })
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('OPEN')
  })

  it('forwards normally when the upstream is unreachable (no probe error leaks)', async () => {
    // A dead upstream port: the probe fails, so the request is forwarded as-is
    // and the proxy's own 502 handler reports the failure.
    const dead = http.createServer()
    await new Promise<void>((resolve) => dead.listen(0, '127.0.0.1', resolve))
    const deadPort = (dead.address() as AddressInfo).port
    await new Promise<void>((resolve) => dead.close(() => resolve()))
    const port = await proxyFor(deadPort, TOKEN)
    const res = await fetch(`http://127.0.0.1:${port}/`, {
      headers: { authorization: basic() },
      redirect: 'manual',
    })
    expect(res.status).toBe(502)
  })
})
