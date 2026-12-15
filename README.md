<div align="center">

# 🍞 BunDraw

### Fresh-baked frame-by-frame animation for macOS.

A native animation app for Apple Silicon Macs, built with SwiftUI, AppKit and Core Graphics.

[**⬇ Download the latest version**](https://github.com/Roonvie/BunDraw/releases/latest)

![Build](https://github.com/Roonvie/BunDraw/actions/workflows/build.yml/badge.svg)
![License](https://img.shields.io/badge/license-MIT-brown)

</div>

---

## A look inside BunDraw

<p align="center">
  <img src="assets/home-screen.webp" alt="BunDraw home screen with canvas presets and recent-project options" width="900">
  <br>
  <em>Start with a canvas preset, continue your last drawing, or open a project.</em>
</p>

<p align="center">
  <img src="assets/workspace.webp" alt="BunDraw animation workspace showing brushes, canvas, layers and frame timeline" width="100%">
  <br>
  <em>The drawing workspace, with brushes, layers, onion skinning and the frame timeline.</em>
</p>

## What's inside

- **30 brushes + 3 erasers:** pencils (HB, 6B, mechanical, color), charcoal, chalk, wax crayon, pastel, ink pen, technical pen, calligraphy, brush pen, fineliner, marker, highlighter, felt tip, round / soft / flat / bristle brushes, oil paint, watercolor, acrylic, dry brush, sumi ink, airbrush, spray paint, splatter, sponge and dotted pen.
- **Pressure sensitivity:** adjust how much pen or trackpad pressure affects each stroke. At 0%, pressure is ignored; at 100%, it is followed fully.
- **Up to 100 layers per frame:** layers belong to the frame you create them on; other frames keep their own.
- **Frame timeline:** thumbnails, add, duplicate, delete, copy, paste and clear.
- **Onion skinning:** previous frames are tinted red and next frames green.
- **Playback:** preview animations at 1–60 FPS, with looping.
- **Project tools:** undo / redo, zoom and pan, autosave, and `.bundraw` project files.
- **Export:** MP4, animated GIF, or a PNG sequence.
- **Layer controls:** select, rename, duplicate, clear or delete layers. Collapse the brush list to save space.
- **Appearance:** choose Default (bread theme), Light, Dark or System in Home screen → Settings. Your choice is remembered.
- **Canvas presets:** start with landscape, Full HD, square, portrait, Reels & Stories (9:16), or Quick Sketch sizes.

The logo is drawn in code using compressed vector data. The build script generates the app icon, so no separate image assets are needed for the logo.

## Build and run

You need a Mac with the Xcode Command Line Tools (`xcode-select --install`) or Xcode.

```bash
git clone https://github.com/Roonvie/BunDraw.git
cd BunDraw
chmod +x build_app.sh
./build_app.sh
open "Bun Draw.app"
```

If macOS says the app is from an unidentified developer, right-click it and choose **Open**.

## Keyboard shortcuts

*Krita defaults; click the canvas first.*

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

```text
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

Issues and pull requests are welcome. Keep it dependency-free, and avoid `@State` / macro-based property wrappers (they break builds that only have the Command Line Tools); use `@StateObject` with a small `ObservableObject` instead.

## License

MIT. See [LICENSE](LICENSE).

## Pressure notes

Wacom and other pen tablets report real pressure. Force Touch trackpads report pressure too. A plain mouse always reports full pressure, so the setting has no visible effect with one.

## Easter eggs

There are a few hidden buns. Keep your eyes (and your keyboard) open. 🥐
