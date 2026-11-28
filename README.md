# Stipple

**A browser darkroom for moving images.**

Turn video, live camera footage, and still images into expressive prints. Processing runs locally on your device.

[Open Stipple](https://seiya058904.github.io/Stipple/) · [Run locally](#run-locally) · [Explore prints](#prints)

![A sample image processed with Stipple](stipple/proofs.webp)

- Five print styles, each with adjustable grain, frame rate, contrast, and threshold.
- Custom palettes, frame sampling, and a draggable before-and-after comparison.
- Export processed frames or video, and record a live camera with optional microphone audio.

## Run locally

With Node.js 22 or later:

```sh
npm ci
npm start
```

Open [127.0.0.1:43817](http://127.0.0.1:43817/). To serve Stipple on a static host, run `npm run build` and serve the contents of `dist/`. All assets are bundled locally. Camera and microphone access require HTTPS or a loopback address.

## Workflow

1. Play the bundled sample, drop a video or image onto the preview, or start the camera.
2. Choose a print from the **Print library**. Adjust grain size, frame rate, contrast, and threshold under **Print controls**. On phones, switch between **Print library** and **Controls** beneath the preview. Each print keeps its adjustments for the current session. **Reset** restores the selected print.
3. Open **Palette** to edit two to four colors or **Sample frame** to extract inks from the current frame. Switch on **Compare** and drag the divider to inspect the original. **Frame PNG** saves the processed frame at its source dimensions.
4. **Export video** processes the full clip from the beginning and keeps the primary audio track. **Record video** captures the live camera preview with optional microphone audio. Use **Finish recording** to save or **Cancel** to discard.

## Prints

| Print | Image treatment |
| --- | --- |
| Vermilion | Indigo and vermilion screens overlap on warm paper. Warm and cool areas drive separate ink plates. |
| Silver Gelatin | A soft silver tone curve and fine fixed grain preserve detail in faces and midtones. |
| Blueprint | A contact negative in Prussian blue with pale lines and tinted shadows. |
| Drypoint | Directional engraved strokes cross in the shadows and open into bare paper. |
| Pocket LCD | Four olive tones on an ordered pixel grid, with a stepped 12 fps cadence. |

## Playback and export

Press **Space** for playback or **C** for comparison. With the timeline focused, the arrow keys move one output frame. Saving a PNG always captures the processed image at source dimensions, including when comparison is visible.

The preview requires WebGL 2. File export uses WebCodecs and prefers H.264/AAC MP4, with a VP9/Opus or VP8/Opus WebM fallback. Decode and encode support depend on the browser and device. Compatible audio can be copied directly. Some sources require browser-native audio transcoding to preserve the timeline in the selected container. Video conversion runs in a dedicated worker on supported devices. The encoded file is assembled in memory, so the maximum practical clip length depends on available memory. Moving the tab to the background finishes a live recording.

## Credits

Stipple is based on [Allen Garvey’s Dithermark](https://github.com/allen-garvey/dithermark). It uses Dithermark's threshold matrices and palette quantizer, together with Mediabunny for file conversion. The shipped renderer uses fixed Bayer, halftone, and blue-noise patterns with no per-frame randomization. The original source is available alongside Stipple. Its separate build is described in [docs/building.md](docs/building.md).

The architectural sample was generated for Stipple. The library proofs and opening poster come from the same sample and renderer. The interface bundles [DM Sans](stipple/dm-sans-license.txt) and [Instrument Serif](stipple/instrument-serif-license.txt) under the SIL Open Font License. See [license.txt](license.txt) for the upstream MIT license.
