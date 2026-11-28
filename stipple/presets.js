import matrices from '../js/shared/bayer-matrix.js';
import quantizer from '../js/worker/optimize-palette/median-cut.js';

export const patterns = [
    { size: 8, ranks: matrices.bayer(8) },
    { size: 8, ranks: matrices.halftone(8) },
    { size: 16, ranks: matrices.blueNoise(16) },
];

export const presets = [
    { name: 'Vermilion', label: 'Two-ink overprint', process: 0, pattern: 1, colors: ['#242033', '#384e85', '#eb5739', '#f5e8c9'], pixel: 2, fps: 18, contrast: 1.10, threshold: 0.47 },
    { name: 'Silver Gelatin', label: 'Silver grain', process: 1, pattern: 2, colors: ['#171819', '#656465', '#b4b2ab', '#f7f4ec'], pixel: 2, fps: 24, contrast: 1.13, threshold: 0.48 },
    { name: 'Blueprint', label: 'Contact negative', process: 2, pattern: 2, colors: ['#0f264c', '#255992', '#629baa', '#e2ecda'], pixel: 2, fps: 20, contrast: 1.12, threshold: 0.48 },
    { name: 'Drypoint', label: 'Etched line', process: 3, pattern: 2, colors: ['#312d27', '#efe3c7'], pixel: 2, fps: 16, contrast: 1.12, threshold: 0.48 },
    { name: 'Pocket LCD', label: 'Four-tone matrix', process: 4, pattern: 0, colors: ['#263426', '#526647', '#93a57a', '#d2d8ab'], pixel: 4, fps: 12, contrast: 1.10, threshold: 0.49 },
];

export const controls = [
    { key: 'pixel', label: 'Grain size', min: 1, max: 16, step: 1, format: n => `${n} px` },
    { key: 'fps', label: 'Frame rate', min: 6, max: 30, step: 1, format: n => `${n} fps` },
    { key: 'contrast', label: 'Contrast', min: 0.5, max: 1.8, step: 0.01, format: n => n.toFixed(2) },
    { key: 'threshold', label: 'Threshold', min: 0.2, max: 0.8, step: 0.01, format: n => n.toFixed(2) },
];

export const rgb = hex => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
const luma = color => color[0] * 0.2126 + color[1] * 0.7152 + color[2] * 0.0722;
export const sortedColors = colors => colors.map(rgb).sort((a, b) => luma(a) - luma(b));

export function extractPalette(pixels, count) {
    // Median cut splits in pairs. Keep both endpoints when reducing four bins to three.
    const bins = count === 3 ? 4 : count;
    const buffer = quantizer.medianCut(pixels, bins, { isMedian: false }, 0, 0, () => {});
    const colors = Array.from({ length: bins }, (_, i) =>
        '#' + Array.from(buffer.subarray(i * 3, i * 3 + 3), v => v.toString(16).padStart(2, '0')).join('')
    ).sort((a, b) => luma(rgb(a)) - luma(rgb(b)));
    if (count !== 3) return colors;
    const middle = (luma(rgb(colors[0])) + luma(rgb(colors[3]))) / 2;
    const distance = color => Math.abs(luma(rgb(color)) - middle);
    return [colors[0], distance(colors[1]) <= distance(colors[2]) ? colors[1] : colors[2], colors[3]];
}

// A contact sheet of the same source frame, rendered by Renderer at print resolution.
let proofs;
export function drawPresetTile(canvas, preset) {
    if (!proofs) {
        const image = new Image();
        image.src = './proofs.webp';
        proofs = image.decode().then(() => image).catch(() => null);
    }
    proofs.then(image => {
        if (!image) return;
        const ctx = canvas.getContext('2d');
        const height = image.height / presets.length;
        const width = Math.min(image.width, height * canvas.width / canvas.height);
        const cropHeight = Math.min(height, width * canvas.height / canvas.width);
        ctx.drawImage(image, (image.width - width) / 2, presets.indexOf(preset) * height + (height - cropHeight) / 2,
            width, cropHeight, 0, 0, canvas.width, canvas.height);
    });
}
