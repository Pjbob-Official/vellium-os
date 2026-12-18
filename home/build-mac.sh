#!/bin/bash
# Build "Vellium Home.app" for this Mac (Apple Silicon) and install it to ~/Applications.
# Uses @electron/packager (fresh, rebranded Electron + our bundle id) and an ad-hoc signature:
# running the raw npm Electron binary gets flagged by XProtect on this Mac.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(dirname "$HERE")"
STAGE="$(mktemp -d)/vellium-home"
OUT="$HERE/dist"
ELECTRON=45.6.1

# stage a copy with the real brand kit (ui/brand/vellium.js is a symlink in the repo)
rsync -a --exclude dist --exclude node_modules --exclude test "$HERE/" "$STAGE/"
rm -f "$STAGE/ui/brand/vellium.js"
cp "$ROOT/design/lib/vellium.js" "$STAGE/ui/brand/vellium.js"
# runtime libraries only (the ad blocker); never the dev Electron binary
(cd "$STAGE" && npm install --omit=dev --no-audit --no-fund --loglevel=error)

# app icon from the brand kit
ICONSET="$(mktemp -d)/vellium.iconset"
mkdir -p "$ICONSET"
(cd "$ROOT/design/tools" && node icon.mjs "$ICONSET/icon_512x512@2x.png" 1024)
for s in 16 32 128 256 512; do
  sips -z $s $s "$ICONSET/icon_512x512@2x.png" --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  sips -z $((s * 2)) $((s * 2)) "$ICONSET/icon_512x512@2x.png" --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$STAGE/vellium.icns"

npx --yes @electron/packager@20.3.1 "$STAGE" "Vellium Home" --platform=darwin --arch=arm64 \
  --electron-version=$ELECTRON --icon="$STAGE/vellium.icns" --app-bundle-id=com.vellium.home \
  --app-category-type=public.app-category.games --out="$OUT" --overwrite --prune=true
APP="$OUT/Vellium Home-darwin-arm64/Vellium Home.app"
codesign --force --deep --sign - "$APP"

# NO_INSTALL=1: just build into dist/ (used when Vellium is running and shouldn't be restarted)
if [ -n "${NO_INSTALL:-}" ]; then echo "Built (not installed): $APP"; exit 0; fi
mkdir -p "$HOME/Applications"
rm -rf "$HOME/Applications/Vellium Home.app"
cp -R "$APP" "$HOME/Applications/"
echo "Installed: $HOME/Applications/Vellium Home.app"
