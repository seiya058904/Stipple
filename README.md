<div align="center">

# Stipple

**A browser darkroom for moving images.**

Turn a video, a photograph, or a live camera into a print.<br>
Choose an ink, shape the grain, and watch the image move.

<p>
  <img src="https://img.shields.io/badge/processing-local-eb7655?style=flat-square" alt="Local processing">
  <img src="https://img.shields.io/badge/prints-5-d8c49e?style=flat-square" alt="Five print styles">
  <img src="https://img.shields.io/badge/input-video%20%C2%B7%20image%20%C2%B7%20camera-798b82?style=flat-square" alt="Video, image and camera input">
  <a href="https://github.com/seiya058904/Stipple/actions/workflows/pages.yml"><img src="https://github.com/seiya058904/Stipple/actions/workflows/pages.yml/badge.svg" alt="Build and deploy"></a>
  <a href="license.txt"><img src="https://img.shields.io/badge/license-MIT-aaa49a?style=flat-square" alt="MIT license"></a>
</p>

<p>
  <a href="https://seiya058904.github.io/Stipple/"><strong>▶ Open Stipple</strong></a>
  &nbsp;·&nbsp; <a href="#prints">Print library</a>
  &nbsp;·&nbsp; <a href="#workflow">How to use</a>
  &nbsp;·&nbsp; <a href="#run-locally">Run locally</a>
</p>

<p><sub>FIVE PRINTS &nbsp;·&nbsp; CUSTOM INKS &nbsp;·&nbsp; VIDEO + CAMERA + IMAGE &nbsp;·&nbsp; LOCAL PROCESSING</sub></p>

<a href="https://seiya058904.github.io/Stipple/"><img src="stipple/proofs.webp" width="720" alt="Five print treatments of the same architectural sample frame"></a>

<p><sub>Print library proofs rendered from Stipple's bundled sample.</sub></p>

</div>

---

> **A small darkroom, right in your browser.**
>
> Stipple turns moving and still images into textured prints. Pick a treatment, make it your own, and save a frame or a finished clip. Your media is processed on your device.

## ✦ Made for experimenting

<table>
<tr>
<td width="50%" valign="top"><h3>🎞️ A print for every mood</h3><p>Move from a two-ink overprint to a silver photograph, a blueprint, an etched line, or a pocket-sized LCD.</p></td>
<td width="50%" valign="top"><h3>🎨 Make the ink yours</h3><p>Adjust grain, frame rate, contrast and threshold. Edit two to four colors or sample a palette from the current frame.</p></td>
</tr>
<tr>
<td valign="top"><h3>◐ See the difference</h3><p>Drag the comparison divider between original and processed images. Each print keeps its adjustments during the session.</p></td>
<td valign="top"><h3>↓ Take it with you</h3><p>Save a full-size PNG, export a processed video with its primary audio track, or record the live camera with optional microphone audio.</p></td>
</tr>
</table>

<a id="prints"></a>
## 🎞️ Five ways to make a print

| Print | Image treatment |
| --- | --- |
| Vermilion | Indigo and vermilion screens overlap on warm paper. Warm and cool areas drive separate ink plates. |
| Silver Gelatin | A soft silver tone curve and fine fixed grain preserve detail in faces and midtones. |
| Blueprint | A contact negative in Prussian blue with pale lines and tinted shadows. |
| Drypoint | Directional engraved strokes cross in the shadows and open into bare paper. |
| Pocket LCD | Four olive tones on an ordered pixel grid, with a stepped 12 fps cadence. |

<a id="workflow"></a>
## ✨ From screen to print

1. Play the bundled sample, drop a video or image onto the preview, or start the camera.
2. Choose a print from the **Print library**. Adjust grain size, frame rate, contrast, and threshold under **Print controls**. On phones, switch between **Print library** and **Controls** beneath the preview. Each print keeps its adjustments for the current session. **Reset** restores the selected print.
3. Open **Palette** to edit two to four colors or **Sample frame** to extract inks from the current frame. Switch on **Compare** and drag the divider to inspect the original. **Frame PNG** saves the processed frame at its source dimensions.
4. **Export video** processes the full clip from the beginning and keeps the primary audio track. **Record video** captures the live camera preview with optional microphone audio. Use **Finish recording** to save or **Cancel** to discard.

## 🎛️ Playback & export

Press **Space** for playback or **C** for comparison. With the timeline focused, the arrow keys move one output frame. Saving a PNG always captures the processed image at source dimensions, including when comparison is visible.

The preview requires WebGL 2. File export uses WebCodecs and prefers H.264/AAC MP4, with a VP9/Opus or VP8/Opus WebM fallback. Decode and encode support depend on the browser and device. Compatible audio can be copied directly. Some sources require browser-native audio transcoding to preserve the timeline in the selected container. Video conversion runs in a dedicated worker on supported devices. The encoded file is assembled in memory, so the maximum practical clip length depends on available memory. Moving the tab to the background finishes a live recording.

<a id="run-locally"></a>
## 🛠️ Run locally

With Node.js 22 or later:

```sh
npm ci
npm start
```

Open [127.0.0.1:43817](http://127.0.0.1:43817/). Run `npm test` for the automated tests. To serve a production build on a static host, run `npm run build` and serve `dist/`. Camera and microphone access require HTTPS or a loopback address.

The [Pages workflow](.github/workflows/pages.yml) installs locked dependencies, runs the tests, builds the app, and deploys `dist/` from `main`.

## 🌱 Origin & credits

Stipple is based on [Allen Garvey’s Dithermark](https://github.com/allen-garvey/dithermark). It uses Dithermark's threshold matrices and palette quantizer, together with Mediabunny for file conversion. The shipped renderer uses fixed Bayer, halftone, and blue-noise patterns with no per-frame randomization. The original source is available alongside Stipple. Its separate build is described in [docs/building.md](docs/building.md).

The architectural sample was generated for Stipple. The library proofs and opening poster come from the same sample and renderer. The interface bundles [DM Sans](stipple/dm-sans-license.txt) and [Instrument Serif](stipple/instrument-serif-license.txt) under the SIL Open Font License. See [license.txt](license.txt) for the upstream MIT license.

---

<p align="center"><strong>Find the grain. Make it move.</strong><br>
<a href="https://seiya058904.github.io/Stipple/">Open Stipple</a> &nbsp;·&nbsp; <a href="https://github.com/seiya058904/Stipple/issues">Issues &amp; feedback</a></p>
