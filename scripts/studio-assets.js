// Offline only. Input names and capture instructions are in docs/living-print.md.
import { join } from 'node:path';
import sharp from 'sharp';

const folder = process.argv[2];
if (!folder) throw new Error('Pass the directory containing the original and current PNG proofs.');
const width = 432;
const height = 156;
const gap = 6;
const crops = [];
for (let i = 0; i < 5; i++) {
    for (const [column, prefix] of ['orig-0-', 'check'].entries()) {
        const input = await sharp(join(folder, prefix + i + '.png'))
            .extract({ left: 940, top: 352, width, height }).png().toBuffer();
        crops.push({ input, left: column * (width + gap), top: i * (height + gap) });
    }
}
await sharp({ create: { width: 2 * width + gap, height: 5 * height + 4 * gap, channels: 3, background: '#1a1b1b' } })
    .composite(crops).webp({ quality: 90 }).toFile('docs/print-comparison.webp');
await sharp(join(folder, 'studio.png')).resize(1280).webp({ quality: 86 }).toFile('docs/studio.webp');
// Temporary poster only. Keep the native dot pitch while limiting transfer size.
const poster = await sharp(join(folder, 'check0.png')).png({ palette: true, colours: 16, dither: 0 }).toBuffer();
await sharp(poster).webp({ lossless: true, effort: 6 }).toFile('stipple/demo.webp');
