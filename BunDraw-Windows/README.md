# 🍞 BunDraw for Windows

The Windows version of BunDraw, a simple frame-by-frame animation app with a warm bread theme. It uses the same project format as the Mac app, so a `.bundraw` file opens on both. (It also runs on Mac and Linux.)

## Get the .exe
Push this folder to GitHub. The **Build Windows app** action makes a portable `.exe` and an installer: Actions → latest run → Artifacts. Publish a release and they attach to it.

## Run it yourself
```
npm install
npm start
```
Build locally on Windows: `npm run dist`.

## What's inside
- 22 brushes and 3 erasers, with typeable size and opacity, stabilizer and pressure from a pen
- 38 shapes in a grouped picker, with fill
- Paint bucket, color picker, editable palette (right-click a circle), saved palettes, "My colors", secret palette (type `sourdough`)
- Select (box and lasso) with move, scale and rotate, plus "select only inside the box or loop"
- Text with 14 fonts, outline, shadow and spacing
- Mirror drawing with movable lines and live preview, grid (squares or a number of lines), guides, golden ratio spiral
- Per-frame layers, light table (onion skin), multi-frame select, copy to next, drag to reorder
- Soundtrack with a smooth waveform and right-click volume, video import for tracing with a loop-clip button
- Export to WebM video (with the soundtrack) or PNGs, with progress and "Show in folder"
- Themes (Bread, Light, Dark, System), customizable shortcuts, a skippable tutorial

## Shared files
`.bundraw` is the same JSON the Mac app uses: strokes are real vector strokes, so brushes, shapes, text pictures, fills and layers come through both ways. The soundtrack is stored as a file path, so on another computer choose it again.

MIT License, © 2026 Roonvie.
