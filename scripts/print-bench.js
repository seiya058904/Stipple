// Run as an ES module from a loopback server rooted at this checkout.
import { Renderer } from '../stipple/renderer.js';
import { presets } from '../stipple/presets.js';

export async function measure(rounds = 6, frames = 60) {
    const image = new Image();
    image.src = new URL('../stipple/sample-frame.webp', import.meta.url);
    await image.decode();
    const input = document.createElement('canvas');
    input.width = 3840;
    input.height = 2160;
    input.getContext('2d').drawImage(image, 0, 0, input.width, input.height);
    const r = new Renderer(document.createElement('canvas'));
    const gl = r.gl;
    const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    try {
        if (!timer) throw new Error('GPU timing unavailable');
        r.resize(input.width, input.height);
        r.upload(input);
        const results = {};
        const byId = id => presets.find(p => p.process === id);
        const edit = (p, width) => i => {
            r.process({ ...p, threshold: 0.35 + (i % 30) / 100 });
            r.present(0, width, Math.round(width * 9 / 16));
        };
        const scenarios = {
            fixed: edit({ ...byId(3), pixel: 2 }, 192),
            equal: i => {
                const preset = byId(i % 5);
                r.process({ ...preset, pixel: preset.process === 4 ? 4 : 2 });
                r.present(0, 900, 506);
            },
            native: edit(byId(0), 3840),
            slider: edit(byId(0), 900),
            fine: edit({ ...byId(2), pixel: 1 }, 900),
            thumb: edit(byId(3), 192),
            switch: i => { r.process(byId(i % 5)); r.present(0, 900, 506); },
            rotate8: i => { r.process(presets[i % presets.length]); r.present(0, 900, 506); },
            split: i => r.present(i / frames, 900, 506),
        };
        // Each print at its shipped defaults, 4K source, preview-sized output.
        for (const preset of presets) scenarios['print:' + preset.name] = edit(preset, 900);
        for (let round = 0; round <= rounds; round++) {
            for (const [name, draw] of Object.entries(scenarios)) {
                r.process(byId(0));
                r.present(0, 900, 506);
                draw(0);
                const query = gl.createQuery();
                gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
                for (let i = 0; i < frames; i++) draw(i);
                gl.endQuery(timer.TIME_ELAPSED_EXT);
                while (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
                    if (gl.isContextLost()) throw new Error('Lost WebGL context');
                    await new Promise(resolve => setTimeout(resolve, 4));
                }
                if (gl.getParameter(timer.GPU_DISJOINT_EXT) || gl.getError()) throw new Error('Invalid timing');
                const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / frames / 1e6;
                if (round) (results[name] ??= []).push(ms);
                gl.deleteQuery(query);
            }
        }
        return results;
    } finally {
        r.dispose();
    }
}
