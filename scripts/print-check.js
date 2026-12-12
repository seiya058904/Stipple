import { Renderer } from '../stipple/renderer.js';
import { presets } from '../stipple/presets.js';

// Readbacks are confined to this offline diagnostic. Compare the actual grid
// to the full-resolution output, including the last partial row and column.
export function verifyPrints() {
    const r = new Renderer(document.createElement('canvas'));
    const gl = r.gl;
    const read = (w, h) => {
        const bytes = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        return bytes;
    };
    let checks = 0;
    try {
        for (const [w, h] of [[1, 1], [63, 37], [13, 51]]) {
            const input = new ImageData(w, h);
            for (let i = 0; i < input.data.length; i++) input.data[i] = (i * 37) % 256;
            r.resize(w, h);
            r.upload(input);
            for (const preset of presets) {
                for (let pixel = 1; pixel <= 16; pixel++) {
                    const settings = { ...preset, pixel, colors: ['#f1dda8', '#042443', '#bb8832', '#124889'].slice(0, 2 + pixel % 3) };
                    r.process(settings);
                    const grid = read(r.gridWidth, r.gridHeight);
                    r.present(0.5, 3, 2);
                    r.present();
                    const actual = read(w, h);
                    for (let y = 0; y < h; y++) {
                        for (let x = 0; x < w; x++) {
                            const cell = Math.floor(y / pixel) * r.gridWidth + Math.floor(x / pixel);
                            const offset = ((h - 1 - y) * w + x) * 4;
                            for (let k = 0; k < 4; k++) {
                                if (actual[offset + k] !== grid[cell * 4 + k]) throw new Error(preset.name + ' output mismatch');
                            }
                        }
                    }
                    r.process(settings);
                    r.present();
                    if (read(w, h).some((v, i) => v !== actual[i]) || gl.getError() || gl.isContextLost()) {
                        throw new Error(preset.name + ' unstable or invalid frame');
                    }
                    checks++;
                }
            }
        }
        return checks;
    } finally {
        r.dispose();
    }
}
