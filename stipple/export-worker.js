import { exportClip } from './export.js';

self.onmessage = async ({ data: { blob, settings } }) => {
    let lastPercent = -1;
    try {
        const canvas = new OffscreenCanvas(1, 1);
        if (typeof VideoDecoder !== 'function' || typeof VideoEncoder !== 'function'
            || !canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false })) {
            self.postMessage({ type: 'fallback' });
            return;
        }
        const result = await exportClip(blob, settings, new AbortController().signal, value => {
            const percent = Math.round(value * 100);
            if (percent === lastPercent) return;
            lastPercent = percent;
            self.postMessage({ type: 'progress', value });
        }, canvas);
        self.postMessage({ type: 'done', result });
    } catch (error) {
        self.postMessage({ type: 'error', message: error.message });
    }
};
