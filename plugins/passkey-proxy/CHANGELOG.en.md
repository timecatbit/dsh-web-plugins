# Changelog

[简体中文](CHANGELOG.md)

All notable changes to DSH Passkey Proxy are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.3] - 2026-12-28

### Changed

- Works with DSH 0.4.0 and uses its new client interfaces, following the official upgrade guides.

### Fixed

- An error in another plugin that offers an entry address no longer breaks "enter DSH automatically after sign-in".

### Removed

- The proxy no longer rewrites DSH's pages and scripts; they pass through unchanged. DSH has needed neither of the two rewrites since 0.2.1-rc.5: adding `crypto.randomUUID` on plain-HTTP LAN pages, and treating remote pages as local ones. On DSH 0.2.1-rc.5, remote pages lose the "Open configuration file" button, which only ever opened the file on the server.

## [0.2.2] - 2026-11-25

### Fixed

- On Windows, after a DSH restart the proxy answered "401 Unauthorized" instead of showing its sign-in page. The check on the sign-in store used Linux and macOS permission bits, so on Windows every file looked readable by others and the store was refused. Other systems are unaffected.

## 0.2.1 - 2026-11-22

### Fixed

- Works with the new sign-in of DSH 0.2.3-alpha.1 and later: after signing in through the proxy you land in DSH instead of DSH's "Connect to this Host" page.

## [0.2.0] - 2026-11-16

### Changed

- **Breaking:** the package is now `@timecatbit/dsh-passkey-proxy` (was `@smanx/dsh-proxy`). Remove the old package before installing this one; your username, password, Passkeys and port carry over. See [Upgrading from the old package names](https://github.com/timecatbit/dsh-web-plugins/blob/main/README.en.md#upgrading-from-the-old-package-names).

## [0.1.16] - 2026-11-14

### Changed

- The docs point to **Settings → Pocket UI** for the home-screen icon. The proxy itself is unchanged.

## 0.1.15 - 2026-11-14

### Changed

- Named **Passkey Proxy** everywhere (was 局域网代理 / LAN Proxy).

### Removed

- The home-screen icon choice, which moved to DSH Pocket UI. The proxy still lets Pocket UI's home-screen icons through without a login.

## 0.1.14 - 2026-11-14

### Fixed

- A newly chosen home-screen icon shows up even when the phone has cached the old one.

## 0.1.13 - 2026-11-14

### Added

- A home-screen icon choice: DSH's own icon, a white whale on black, or a black whale on white.

## 0.1.12 - 2026-11-14

### Fixed

- A phone that adds DSH to its home screen through the proxy shows the DeepSeek icon instead of a blank tile.

## 0.1.11 - 2026-11-14

### Fixed

- The status card in the proxy settings fits narrow windows; long values wrap instead of being cut off.

## 0.1.10 - 2026-11-14

### Changed

- Tested on DSH 0.2.2-rc.3. No code change.

## 0.1.9 - 2026-11-12

### Changed

- Supports DSH 0.2.1-rc.5 and every later version. The README lists the versions actually tested.

## 0.1.8 - 2026-11-10

### Added

- First release in its own repository, installable from DSH Discover. Derived from [smanx/dsh-proxy](https://github.com/smanx/dsh-proxy) 0.1.7, with password and HTTPS Passkey sign-in.

[Unreleased]: https://github.com/timecatbit/dsh-passkey-proxy/compare/v0.2.3...HEAD
[0.2.3]: https://github.com/timecatbit/dsh-passkey-proxy/releases/tag/v0.2.3
[0.2.2]: https://github.com/timecatbit/dsh-passkey-proxy/releases/tag/v0.2.2
[0.2.0]: https://github.com/timecatbit/dsh-passkey-proxy/releases/tag/v0.2.0
[0.1.16]: https://github.com/timecatbit/dsh-passkey-proxy/releases/tag/v0.1.16
