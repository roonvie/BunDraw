<div align="center">

<img src="assets/logo.png" alt="BunDraw logo" width="140">

# BunDraw

**Frame-by-frame animation for Mac and Windows. Free and open source.**

### [⬇ Download for Mac or Windows](https://github.com/Roonvie/BunDraw/releases/latest)

<img src="assets/editor.png" alt="BunDraw editor with brushes, canvas, layers and timeline" width="100%">

</div>

## What you can do

- **Draw** with 22 brushes, 3 erasers, shapes, fill, text and pictures.
- **Animate** on a frame timeline with onion skin, layers and a soundtrack.
- **Stay precise** with selection, mirror drawing, grid, guides and a golden spiral.
- **Trace video** by importing a clip as frames.
- **Export** video (MP4 on Mac, WebM on Windows) or PNG frames.
- **Make it yours** with Default, Light, Dark or System themes and custom shortcuts.

Projects are saved as `.bundraw` files that open on both Mac and Windows.

<div align="center">
<img src="assets/home.png" alt="BunDraw home screen with your projects" width="90%">
<br><br>
<img src="assets/new-drawing.png" alt="New drawing window with canvas size presets" width="420">
</div>

## Install

**Mac** (Apple Silicon, macOS 13 or later): download the Mac file from the latest release. If macOS blocks it, right-click the app and choose **Open**.

**Windows:** download the Windows file from the latest release. The app is unsigned, so Windows may show a warning.

<details>
<summary><b>Build it yourself</b></summary>

Mac (needs the Xcode Command Line Tools):

```bash
git clone https://github.com/Roonvie/BunDraw.git
cd BunDraw
./build_app.sh
```

Windows (needs Node.js 22 or later):

```bash
cd BunDraw-Windows
npm install
npm start
```

</details>

<details>
<summary><b>Keyboard shortcuts</b></summary>

On Windows, use Ctrl in place of ⌘.

| Key | Action |
| --- | --- |
| B / E / P | Brush / eraser / color picker |
| X / D | Swap / reset colors |
| `[` / `]` | Smaller / bigger brush |
| Space | Play / pause (hold and drag to pan) |
| ← / → | Previous / next frame |
| N | Onion skin |
| ⌘Z / ⇧⌘Z | Undo / redo |
| ⌘S | Save |

</details>

## Contributing

Issues and pull requests are welcome.

## License

[MIT](LICENSE) © 2026 Roonvie
