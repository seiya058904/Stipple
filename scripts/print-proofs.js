import { Renderer } from '../stipple/renderer.js';
import { presets, proofSize } from '../stipple/presets.js';

// Run from the same loopback server as print-bench.js. Rows are permanent IDs.
export async function proofs() {
    const image = new Image();
    image.src = new URL('../stipple/sample-frame.webp', import.meta.url);
    await image.decode();
    const sheet = document.createElement('canvas');
    sheet.width = proofSize.width;
    sheet.height = (1 + Math.max(...presets.map(p => p.process))) * proofSize.height;
    const ctx = sheet.getContext('2d');
    const renderer = new Renderer(document.createElement('canvas'));
    try {
        renderer.resize(image.width, image.height);
        renderer.upload(image);
        for (const preset of presets) {
            renderer.process(preset);
            renderer.present(0, proofSize.width, proofSize.height);
            ctx.drawImage(renderer.canvas, 0, preset.process * proofSize.height);
        }
        if (renderer.gl.getError() || renderer.gl.isContextLost()) throw new Error('Proof rendering failed');
        const url = sheet.toDataURL('image/webp', 0.82);
        if (!url.startsWith('data:image/webp')) throw new Error('Use a browser with WebP encoding');
        return url;
    } finally {
        renderer.dispose();
    }
}
