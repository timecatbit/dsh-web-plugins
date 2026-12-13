#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "$0")/.." && pwd -P)
temp=$(mktemp -d)
trap 'rm -rf -- "$temp"' EXIT
dist="$root/dist"
proxy="$root/plugins/passkey-proxy"
mobile="$root/plugins/mobile-layout"
gateway="$root/plugins/im-gateway"
mkdir -p "$dist"
# iCloud Drive (Desktop & Documents sync) leaves "name 2.ext" copies when a build deletes and rewrites files, and a
# package's "files" list would ship them. Remove them before packing; refuse any archive that still holds one.
drop_sync_copies() {
  find "$1" -path '*/node_modules' -prune -o -type f -name '* [0-9].*' -print -delete
}
check_archive() {
  if tar -tzf "$1" | grep -E '/[^/]* [0-9]+(\.[^/]*)?$'; then
    echo "error: $1 contains sync-conflict copies (see above)" >&2
    exit 1
  fi
}
(
  cd "$proxy/dsh-proxy"
  pnpm install --frozen-lockfile
  pnpm run check
)
(
  cd "$proxy"
  drop_sync_copies "$proxy"
  npm pack --ignore-scripts --pack-destination "$dist"
)
(
  cd "$mobile/home-screen"
  pnpm install --frozen-lockfile
  pnpm run check
)
python3 "$mobile/build_dsh_ui_mobile_compat.py" "$temp/compat.tgz"
python3 "$mobile/build_dsh_ui_mobile_layout_only.py" "$temp/compat.tgz" "$temp/layout.tgz"
python3 "$mobile/build_dsh_phone_layout.py" "$temp/layout.tgz" "$dist/timecatbit-dsh-pocket-ui-0.2.2.tgz"
(
  cd "$gateway"
  pnpm install --frozen-lockfile
  pnpm run check
  drop_sync_copies "$gateway"
  npm pack --ignore-scripts --pack-destination "$dist"
)
(
  cd "$dist"
  for archive in timecatbit-dsh-pocket-ui-0.2.2.tgz timecatbit-dsh-passkey-proxy-0.2.2.tgz timecatbit-dsh-im-gateway-0.4.1.tgz; do
    check_archive "$archive"
  done
  if command -v sha256sum >/dev/null; then
    sha256sum timecatbit-dsh-pocket-ui-0.2.2.tgz timecatbit-dsh-passkey-proxy-0.2.2.tgz timecatbit-dsh-im-gateway-0.4.1.tgz > SHA256SUMS
  else
    shasum -a 256 timecatbit-dsh-pocket-ui-0.2.2.tgz timecatbit-dsh-passkey-proxy-0.2.2.tgz timecatbit-dsh-im-gateway-0.4.1.tgz > SHA256SUMS
  fi
)
