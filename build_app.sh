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
cp Resources/Logo.png "$APP/Contents/Resources/Logo.png"

# App icon: build a fresh .icns from the iconset, or fall back to the pre-built one.
if iconutil -c icns Resources/AppIcon.iconset -o "$APP/Contents/Resources/AppIcon.icns" 2>/dev/null; then
    echo "Icon created from the iconset."
else
    cp Resources/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
    echo "Icon copied."
fi

# Ad-hoc sign so it launches on Apple Silicon
codesign --force --deep --sign - "$APP"

# Make Finder refresh the icon
touch "$APP"

echo "✅ Done: $PWD/$APP"
echo "Run it with:  open \"$APP\""
