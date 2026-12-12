import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareEncoder, recordCamera } from './camera-recording.js';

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

test('canceling during preparation never opens the capture stream', async () => {
    const abort = new AbortController();
    abort.abort();
    const canvas = { captureStream: assert.fail };
    await assert.rejects(recordCamera(canvas, 24, true, abort.signal, assert.fail), { name: 'AbortError' });
});
