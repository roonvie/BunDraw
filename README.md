# 🍞 Bun Draw

A frame-by-frame animation app for Apple Silicon Macs, in a warm bun-brown theme.
Native Swift (SwiftUI + AppKit + Core Graphics). No dependencies.

![build](https://github.com/Roonvie/BunDraw/actions/workflows/build.yml/badge.svg) ![license](https://img.shields.io/badge/license-MIT-brown)

## Build and run

You need a Mac with the Xcode Command Line Tools (`xcode-select --install`) or Xcode.

```bash
git clone https://github.com/Roonvie/BunDraw.git
cd BunDraw
chmod +x build_app.sh
./build_app.sh
open "Bun Draw.app"
```

If macOS says the app is from an unidentified developer, right-click it and choose Open.

## What's in it

- **Home screen** with canvas presets (including 9:16 for reels), Continue, Open and recent files. Picking one drops you straight into the drawing page
- **33 brushes**: pencils (HB, 6B, mechanical, color), charcoal, chalk, wax crayon, pastel, ink pen, technical pen,
  calligraphy, brush pen, fineliner, marker, highlighter, felt tip, round / soft / flat / bristle brushes, oil paint,
  watercolor, acrylic, dry brush, sumi ink, airbrush, spray paint, splatter, sponge, dotted pen, plus 3 erasers
- **Pressure sensitivity setting** (0% ignores pressure, 100% follows it fully)
- **Up to 100 layers per frame**. Layers belong to the frame you create them on; other frames keep their own
- Frame timeline with thumbnails: add, duplicate, delete, copy, paste, clear
- Onion skinning (previous frames tinted red, next frames green)
- Playback with FPS (1-60) and loop
- Undo / redo, zoom and pan, autosave, `.bundraw` project files
- Export to MP4, animated GIF, or a PNG sequence
- Layers: click to select, right-click to rename, duplicate, clear or delete. Collapse the brush list to save space
- The logo is drawn in code (about 19 KB of compressed vector data), so there are no image assets; the build script generates the app icon from it
- White paper by default (change it in the Layers panel)
- **Appearance** (Home screen > Settings): Default (bread theme), Light, Dark, or System (follows your Mac's Light/Dark setting). Your choice is remembered

## Shortcuts (Krita defaults; click the canvas first)

| Key | Action |
| --- | --- |
| B | Brush |
| E | Toggle eraser |
| P | Color picker (or ⌘-click on the canvas) |
| X / D | Swap front and back color / reset to black and white |
| `[` / `]` | Smaller / bigger brush |
| I / O | Lower / raise opacity |
| Space + drag | Pan the canvas |
| Space (tap) | Play / pause |
| Scroll wheel / pinch | Zoom in or out at the cursor (Shift + scroll pans) |
| ⌘ + / ⌘ - | Zoom in / out |
| 1 / 2 | Zoom to 100% / fit to screen |
| ← / → | Previous / next frame (`,` and `.` also work) |
| Insert (or ⌘⇧N) | New layer |
| ⌘J | Duplicate layer |
| Delete | Clear layer |
| ⇧ Delete | Delete layer |
| Page Up / Page Down | Select layer above / below |
| ⌘ Page Up / ⌘ Page Down | Move layer up / down |
| ⌘Z / ⇧⌘Z | Undo / redo |
| ⌘N / ⌘O / ⌘S / ⇧⌘S | New / open / save / save as |
| F5 | Export MP4 |
| N | Toggle onion skin |
| ⌘⏎ | New frame |

Not included from Krita: mirror mode (M) and selections.

## Project layout

```
Sources/BunDraw/
  BunDrawApp.swift   app entry, menus
  AppState.swift     project state, undo, files, export hooks
  Models.swift       stroke / layer / frame / project types
  Brushes.swift      the brush catalogue
  Renderer.swift     brush engine (stamps dabs along strokes)
  CanvasView.swift   drawing surface, zoom, shortcuts
  Views.swift        SwiftUI screens and panels
  Theme.swift        Bread / Light / Dark palettes
  LogoAssets.swift   vector logo and icon generator
  Exporter.swift     MP4 / GIF / PNG export
```

## Contributing

Issues and pull requests are welcome. Keep it dependency-free, and avoid `@State` / macro-based property wrappers
(they break builds that only have the Command Line Tools); use `@StateObject` with a small `ObservableObject` instead.

## License

MIT, see [LICENSE](LICENSE).

## Pressure notes

Wacom and other pen tablets report real pressure. Force Touch trackpads report pressure too.
A plain mouse always reports full pressure, so the setting has no visible effect with one.

## Easter eggs

There are a few hidden buns. Keep your eyes (and your keyboard) open. 🥐
