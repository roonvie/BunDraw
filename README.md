<div align="center">

<img src="assets/logo.png" alt="BunDraw logo" width="140">

# BunDraw

**Frame-by-frame animation for Mac, Windows and Android. Free and open source.**

### [⬇ Download the latest version](https://github.com/Roonvie/BunDraw/releases/latest)

<img src="assets/editor.png" alt="BunDraw editor with brushes, canvas, layers and timeline" width="100%">

</div>

## Features

- **Draw** with 22 brushes, 3 erasers, shapes, fill, text and pictures.
- **Animate** with onion skin, layers and a soundtrack you can scrub through.
- **Stay precise** with selection, mirror drawing, flip view, grid, guides and a golden spiral.
- **Export** video, GIF or PNG frames, with size presets and transparent PNGs.
- **Learn** from the sample animation included on first launch.
- **Make it yours** with four themes, resizable panels on desktop and custom shortcuts.

<div align="center">
<img src="assets/home.png" alt="BunDraw home screen" width="90%">
<br><br>
<img src="assets/new-drawing.png" alt="Canvas size presets" width="420">
</div>

## Install

| Device | What to download | Notes |
| --- | --- | --- |
| Mac | The Mac file | Apple Silicon, macOS 13 or later. If blocked, right-click the app and choose **Open**. |
| Windows | The `.exe` | Runs without installing. Windows may warn about an unknown publisher. |
| Android | The `.apk` | Android 10 or later. Allow installs from your browser or file manager. |

Projects are saved as `.bundraw` files, shared by all three versions. Video exports are MP4 or MOV on Mac and WebM on Windows and Android.

<details>
<summary><b>Build it yourself</b></summary>

The Mac app is at the top level of this repo:

```bash
./build_app.sh
```

Windows and Android share the code in `BunDraw-windroid`. To run the desktop version (needs Node.js 22 or later):

```bash
cd BunDraw-windroid
npm install
npm start
```

</details>

## License

[MIT](LICENSE) © 2026 Roonvie
