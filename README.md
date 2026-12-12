<p align="center">
  <a href="https://seiya058904.github.io/Stipple/"><img src="docs/readme-cover.svg" width="100%" alt="Stipple — a browser darkroom. Illustrated cover with a vermilion halftone sun on warm paper."></a>
</p>

<div align="center">

# Stipple

**A browser darkroom for moving images.**

Turn a video, a photograph, or a live camera into a print.<br>
Choose an ink, shape the grain, and watch the image move.

<p>
  <img src="https://img.shields.io/badge/processing-local-eb7655?style=flat-square" alt="Local processing">
  <img src="https://img.shields.io/badge/prints-8-d8c49e?style=flat-square" alt="Eight print styles">
  <img src="https://img.shields.io/badge/input-video%20%C2%B7%20image%20%C2%B7%20camera-798b82?style=flat-square" alt="Video, image and camera input">
  <a href="https://github.com/seiya058904/Stipple/actions/workflows/pages.yml"><img src="https://github.com/seiya058904/Stipple/actions/workflows/pages.yml/badge.svg" alt="Build and deploy"></a>
  <a href="license.txt"><img src="https://img.shields.io/badge/license-MIT-aaa49a?style=flat-square" alt="MIT license"></a>
</p>

<p>
  <a href="https://seiya058904.github.io/Stipple/"><strong>▶ Open Stipple</strong></a>
  &nbsp;·&nbsp; <a href="#prints">Print library</a>
  &nbsp;·&nbsp; <a href="#workflow">How to use</a>
  &nbsp;·&nbsp; <a href="#controls">Controls</a>
  &nbsp;·&nbsp; <a href="#inside">Inside Stipple</a>
  &nbsp;·&nbsp; <a href="#run-locally">Run locally</a>
</p>

<p><sub>EIGHT PRINTS &nbsp;·&nbsp; CUSTOM INKS &nbsp;·&nbsp; VIDEO + CAMERA + IMAGE &nbsp;·&nbsp; LOCAL PROCESSING</sub></p>

<img src="docs/studio.webp" width="960" alt="Stipple playing the architectural sample in Risograph, with eight proofs and a plate offset control">

<p><sub>Risograph on the bundled sample · <a href="docs/print-motion.mp4">Watch three processes side by side</a></sub></p>

</div>

---

> **A small darkroom, right in your browser.**
>
> Stipple turns moving and still images into textured prints. Pick a treatment, make it your own, and save a frame or a finished clip. Your media is processed on your device.

## ✦ Made for experimenting

<table>
<tr>
<td width="50%" valign="top"><h3>🎞️ A print for every mood</h3><p>Try the offset drums of Risograph, the warm shadows of Mezzotint or the sweeping cuts of Woodcut alongside the original five prints.</p></td>
<td width="50%" valign="top"><h3>🎨 Make the ink yours</h3><p>Adjust grain, frame rate, contrast and threshold. Edit two to four colors or sample a palette from the current frame.</p></td>
</tr>
<tr>
<td valign="top"><h3>◐ See the difference</h3><p>Drag the comparison divider between original and processed images. Each print keeps its adjustments during the session.</p></td>
<td valign="top"><h3>↓ Take it with you</h3><p>Save a full-size PNG, export a processed video with its primary audio track, or record the live camera with optional microphone audio.</p></td>
</tr>
</table>

## 🖼️ One image, eight interpretations

<p align="center"><img src="stipple/sample-frame.webp" width="720" alt="The architectural source frame used for Stipple's sample"></p>
<p align="center"><sub>The architectural sample before printing. <a href="stipple/proofs.webp">See all eight proofs</a>.</sub></p>

The library starts with a distinct visual process for each print. Choose a thumbnail to see the print on your own frame. Use the arrow keys to browse and Enter to select. Change the palette for a new direction, or keep the original inks as a starting point.

<a id="prints"></a>
## 🎞️ Eight ways to make a print

| Print | Image treatment |
| --- | --- |
| Vermilion | Indigo and vermilion screens overlap on warm paper. Warm and cool areas drive separate ink plates. |
| Silver Gelatin | A soft silver tone curve and fine fixed grain preserve detail in faces and midtones. |
| Blueprint | A cyanotype print in Prussian blue with pale reserved edges and crisp highlights. |
| Drypoint | Directional engraved strokes cross in the shadows and open into bare paper. |
| Pocket LCD | Four olive tones on an ordered pixel grid, with a stepped 12 fps cadence. |
| Risograph | Teal and rose inks separate by color and overlap in a deep violet. **Plate offset** shifts the second drum. |
| Mezzotint | Warm light emerges from a dark ground. **Grain depth** changes the texture most strongly in the midtones. |
| Woodcut | Wavering parallel gouges carve out light while key-block cuts hold strong contours. **Roughness** varies the width and break of each cut. |

[Watch the four-second motion study](docs/print-motion.mp4) · Risograph, Mezzotint and Woodcut from left to right. Each panel is a center crop of a real video export.

<details>
<summary>Compare the five original prints before and after refinement</summary>

Left shows the previous defaults at 38d5f35. Right shows the same detail with the new defaults. From top to bottom, Vermilion softens dot edges, Silver Gelatin retains more highlights, Blueprint picks out contours, Drypoint uses finer strokes and Pocket LCD centers the tonal range.

![Five matched architectural crops before and after refinement](docs/print-comparison.webp)

</details>

### ✦ Tune the image

| Control | What it changes | Range |
| --- | --- | --- |
| **Grain size** | The scale of the print texture | 1–16 px |
| **Frame rate** | The cadence of the processed image | 6–30 fps |
| **Contrast** | The separation between light and dark | 0.50–1.80 |
| **Threshold** | Where the print shifts between tones | 0.20–0.80 |

Risograph, Mezzotint and Woodcut each add one control from 0 to 100%. The palette summary runs from dark ink to light paper, even if you edit the colors in a different order. **Reset** restores the selected print. Other edits stay available for the session.

<a id="workflow"></a>
## ✨ From screen to print

1. Play the bundled sample, drop a video or image onto the preview, or start the camera.
2. Choose a print from the **Print library**. Adjust grain size, frame rate, contrast, and threshold under **Print controls**. On phones, switch between **Print library** and **Controls** beneath the preview. Each print keeps its adjustments for the current session. **Reset** restores the selected print.
3. Open **Palette** to edit two to four colors or **Sample frame** to extract inks from the current frame. Switch on **Compare** and drag the divider to inspect the original. **Frame PNG** saves the processed frame at its source dimensions.
4. **Export video** processes the full clip from the beginning and keeps the primary audio track. **Record video** captures the live camera preview with optional microphone audio. Use **Finish recording** to save or **Cancel** to discard.

<a id="controls"></a>
## ⌨️ A few useful controls

| Action | Control |
| --- | --- |
| Play or pause | <kbd>Space</kbd> |
| Toggle original / print comparison | <kbd>C</kbd> |
| Step one output frame | <kbd>←</kbd> / <kbd>→</kbd> with the timeline focused |
| Inspect the original | Turn on **Compare** and drag the divider |
| Restore a print | **Reset** in the print controls |

<a id="export"></a>
## 📤 Keep what you make

| Output | What it saves |
| --- | --- |
| **Frame PNG** | The processed current frame at source dimensions, even when comparison is visible |
| **Export video** | The full processed clip from the beginning, with the primary audio track when supported |
| **Record video** | The live camera preview, with optional microphone audio; finish to save or cancel to discard |

> [!NOTE]
> Camera and microphone access require permission and a secure context (HTTPS or a loopback address). Browser and device codec support affects video import and export.

### Playback & export details

Press **Space** for playback or **C** for comparison. With the timeline focused, the arrow keys move one output frame. Saving a PNG always captures the processed image at source dimensions, including when comparison is visible.

The preview requires WebGL 2. File export uses WebCodecs and prefers H.264/AAC MP4, with a VP9/Opus or VP8/Opus WebM fallback. Decode and encode support depend on the browser and device. Compatible audio can be copied directly. Some sources require browser-native audio transcoding to preserve the timeline in the selected container. Video conversion runs in a dedicated worker on supported devices. Encoded data is assembled into a local download in chunks. Long clips still depend on the browser's available resources. Moving the tab to the background finishes a live recording.

<a id="inside"></a>
## ⚙️ Inside the darkroom

The preview uses **WebGL 2** to render each treatment. Fixed Bayer, halftone and blue-noise patterns give the prints their structure without choosing a new random pattern on every frame. The palette sampler uses median-cut quantization; [Mediabunny](https://mediabunny.dev/) handles media conversion alongside browser media APIs.

<details>
<summary><strong>Source map &amp; development</strong></summary>

| Path | Responsibility |
| --- | --- |
| [`stipple/main.js`](stipple/main.js) | Connects the interface, media and preview |
| [`stipple/renderer.js`](stipple/renderer.js) | WebGL print rendering |
| [`stipple/presets.js`](stipple/presets.js) | Print defaults, controls and palette extraction |
| [`stipple/media.js`](stipple/media.js) | Media input and playback |
| [`stipple/export.js`](stipple/export.js) · [`stipple/export-worker.js`](stipple/export-worker.js) · [`stipple/export-target.js`](stipple/export-target.js) | Video export, worker processing and local file assembly |
| [`stipple/camera-recording.js`](stipple/camera-recording.js) | Camera recording |
| [`stipple/index.html`](stipple/index.html) · [`stipple/style.css`](stipple/style.css) | Interface and styling |

</details>

<a id="run-locally"></a>
## 🛠️ Run locally

With Node.js 22 or later:

```sh
npm ci
npm start
```

Open [127.0.0.1:43817](http://127.0.0.1:43817/). Run `npm test` for the automated tests. To serve a production build on a static host, run `npm run build` and serve `dist/`. Camera and microphone access require HTTPS or a loopback address.

See the [studio validation notes](docs/living-print.md) for reproducible proofs, browser checks and GPU measurements.

The [Pages workflow](.github/workflows/pages.yml) installs locked dependencies, runs the tests, builds the app, and deploys `dist/` from `main`.

## 🌱 Origin & credits

Stipple is based on [Allen Garvey’s Dithermark](https://github.com/allen-garvey/dithermark). It uses Dithermark's threshold matrices and palette quantizer, together with Mediabunny for file conversion. The shipped renderer uses fixed Bayer, halftone, and blue-noise patterns with no per-frame randomization. The original source is available alongside Stipple. Its separate build is described in [docs/building.md](docs/building.md).

The architectural sample was generated for Stipple. The library proofs and opening poster come from the same sample and renderer. The interface bundles [DM Sans](stipple/dm-sans-license.txt) and [Instrument Serif](stipple/instrument-serif-license.txt) under the SIL Open Font License. See [license.txt](license.txt) for the upstream MIT license.

---

<p align="center"><strong>Find the grain. Make it move.</strong><br>
<a href="https://seiya058904.github.io/Stipple/">Open Stipple</a> &nbsp;·&nbsp; <a href="https://github.com/seiya058904/Stipple/issues">Issues &amp; feedback</a></p>
