import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareEncoder, prepareExportEncoder, recordCamera } from './camera-recording.js';

test('camera discovery uses the requested size and cannot veto recorder fallback', async t => {
    const previous = globalThis.VideoEncoder;
    t.after(() => {
        if (previous === undefined) delete globalThis.VideoEncoder;
        else globalThis.VideoEncoder = previous;
    });
    let config;
    globalThis.VideoEncoder = {
        async isConfigSupported(options) {
            config = options;
            throw new Error('No hardware encoder');
        },
    };
    await prepareEncoder(1280, 720, 20);
    assert.deepEqual([config.width, config.height, config.framerate], [1280, 720, 20]);
    delete globalThis.VideoEncoder;
    await prepareEncoder(1280, 720, 20);
});

test('export encoder warm-up rounds odd sizes and picks High profile level', async t => {
    const previous = globalThis.VideoEncoder;
    t.after(() => {
        if (previous === undefined) delete globalThis.VideoEncoder;
        else globalThis.VideoEncoder = previous;
    });
    const seen = [];
    globalThis.VideoEncoder = {
        async isConfigSupported(options) {
            seen.push(options);
            return { supported: true };
        },
    };
    await prepareExportEncoder(639, 361, 18);
    await prepareExportEncoder(3840, 2160, 24);
    assert.deepEqual([seen[0].codec, seen[0].width, seen[0].height], ['avc1.640028', 640, 362]);
    assert.deepEqual([seen[1].codec, seen[1].width, seen[1].height], ['avc1.640033', 3840, 2160]);
});

test('canceling during preparation never opens the capture stream', async () => {
    const abort = new AbortController();
    abort.abort();
    const canvas = { captureStream: assert.fail };
    await assert.rejects(recordCamera(canvas, 24, true, abort.signal, assert.fail), { name: 'AbortError' });
});
