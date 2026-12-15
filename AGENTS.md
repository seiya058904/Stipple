# Stipple

For the published studio, start at `stipple/main.js` and `build/webpack.stipple.js`. The upstream Dithermark build is separate. Check the explicit asset list when adding files referenced by HTML or CSS.

When changing video processing, compare preview and exported frames from the same clip. Preserve the shared sRGB conversion in `stipple/media.js` and `stipple/export.js`, including the Android canvas fallback. Consume decoded surfaces synchronously while Mediabunny owns them.

For print shader changes, use the browser diagnostic `verifyPrints` in `scripts/print-check.js` to compare the grid with full-resolution output at partial edges. Keep GPU readbacks out of the playback loop.
