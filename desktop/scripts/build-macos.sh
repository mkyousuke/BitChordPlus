#!/bin/bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_VERSION="3.9.0"
APP_NAME="YouTube Music — BitChord.app"
OUT_DIR="$ROOT_DIR/build-macos/native-dmg"
APP_DIR="$OUT_DIR/$APP_NAME"
DMG_PATH="$ROOT_DIR/build-macos/YT-Music-BitChord-v${APP_VERSION}-macOS.dmg"

if [ "$(uname -s)" != "Darwin" ]; then
  echo "Ce script natif DMG doit être exécuté sur macOS (utilisez 'node scripts/build-macos.mjs' sous Windows)."
  exit 1
fi

cd "$ROOT_DIR"
npm run build

rm -rf "$OUT_DIR"
mkdir -p "$APP_DIR/Contents/MacOS" "$APP_DIR/Contents/Resources/app/dist" "$APP_DIR/Contents/Resources/bin" "$APP_DIR/Contents/Resources/native"

./node_modules/.bin/esbuild server/index.js --bundle --platform=node --format=cjs --outfile="$APP_DIR/Contents/Resources/app/server.cjs" --minify
cp -R dist/* "$APP_DIR/Contents/Resources/app/dist/"
cp "$(command -v node)" "$APP_DIR/Contents/Resources/bin/node"
chmod +x "$APP_DIR/Contents/Resources/bin/node"

if [ -f native/macos/AppIcon.icns ]; then
  cp native/macos/AppIcon.icns "$APP_DIR/Contents/Resources/AppIcon.icns"
fi
cp native/macos/YTMWebViewHost.swift "$APP_DIR/Contents/Resources/native/YTMWebViewHost.swift"

if command -v swiftc >/dev/null 2>&1; then
  swiftc -O native/macos/YTMWebViewHost.swift -framework Cocoa -framework WebKit -o "$APP_DIR/Contents/MacOS/YTMWebViewHost"
  chmod +x "$APP_DIR/Contents/MacOS/YTMWebViewHost"
fi

cat > "$APP_DIR/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>fr</string>
  <key>CFBundleDisplayName</key>
  <string>YouTube Music — BitChord</string>
  <key>CFBundleExecutable</key>
  <string>YT-Music-BitChord</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>com.bitchord.ytmusic</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>YouTube Music — BitChord</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>${APP_VERSION}</string>
  <key>CFBundleVersion</key>
  <string>${APP_VERSION}</string>
  <key>LSApplicationCategoryType</key>
  <string>public.app-category.music</string>
  <key>LSMinimumSystemVersion</key>
  <string>12.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsLocalNetworking</key>
    <true/>
  </dict>
</dict>
</plist>
EOF

cat > "$APP_DIR/Contents/MacOS/YT-Music-BitChord" <<'EOF'
#!/bin/bash
set -euo pipefail
MACOS_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_RES="$(cd "$MACOS_DIR/../Resources" && pwd)"
export YTM_DESKTOP=1
export SERVE_STATIC=1
export YTM_STATIC_DIR="$APP_RES/app/dist"
export PORT="${PORT:-5173}"
if [ -x "$MACOS_DIR/YTMWebViewHost" ]; then
  exec "$MACOS_DIR/YTMWebViewHost" --node "$APP_RES/bin/node" --server "$APP_RES/app/server.cjs" --dist "$APP_RES/app/dist"
else
  exec "$APP_RES/bin/node" "$APP_RES/app/server.cjs"
fi
EOF
chmod +x "$APP_DIR/Contents/MacOS/YT-Music-BitChord"

if [ -x "$APP_DIR/Contents/MacOS/YTMWebViewHost" ] && command -v codesign >/dev/null 2>&1; then
  codesign --force --sign - "$APP_DIR/Contents/MacOS/YTMWebViewHost" || true
fi

rm -f "$DMG_PATH"
ln -sfn /Applications "$OUT_DIR/Applications"
hdiutil create -volname "YouTube Music — BitChord" -srcfolder "$OUT_DIR" -ov -format UDZO "$DMG_PATH"
echo "DMG créé : $DMG_PATH"
