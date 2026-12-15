#!/usr/bin/env bash
# Builds "Bun Draw.app" for Apple Silicon (arm64).
set -euo pipefail
cd "$(dirname "$0")"

APP="Bun Draw.app"

echo "🍞 Baking (swift build, arm64)…"
swift build -c release --arch arm64
BIN="$(swift build -c release --arch arm64 --show-bin-path)/BunDraw"

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN" "$APP/Contents/MacOS/BunDraw"
cp Resources/Info.plist "$APP/Contents/Info.plist"

# App icon: the app draws its own logo in code and writes the iconset, then iconutil makes the .icns.
ICONSET="$(mktemp -d)/AppIcon.iconset"
"$APP/Contents/MacOS/BunDraw" --make-iconset "$ICONSET"
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns" || echo "(icon step skipped)"

# Ad-hoc sign so it launches on Apple Silicon
codesign --force --deep --sign - "$APP"

# Make Finder refresh the icon
touch "$APP"

echo "✅ Done: $PWD/$APP"
echo "Run it with:  open \"$APP\""
