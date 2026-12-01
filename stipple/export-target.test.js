import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { BufferTarget, EncodedPacket, EncodedVideoPacketSource, Mp4OutputFormat, Output, WebMOutputFormat } from 'mediabunny';
import { createExportTarget } from './export-target.js';

const packetBytes = 1024 * 1024;

async function mux(format, target) {
    const output = new Output({ format, target });
    const video = new EncodedVideoPacketSource('vp9');
    output.addVideoTrack(video, { frameRate: 4 });
    await output.start();
    const decoderConfig = { codec: 'vp09.00.10.08', codedWidth: 320, codedHeight: 180 };
    for (let frame = 0; frame < 10; frame++) {
        // Only the container writer is exercised. No decoder consumes the payload.
        const data = new Uint8Array(packetBytes).fill(frame);
        await video.add(new EncodedPacket(data, 'key', frame / 4, 1 / 4), { decoderConfig });
    }
    await output.finalize();
}

for (const [name, format] of [['MP4', new Mp4OutputFormat({ fastStart: false })], ['WebM', new WebMOutputFormat()]]) {
    test(`${name} streaming export preserves the complete container across chunks and header rewrites`, async t => {
        t.mock.method(Date, 'now', () => 1_700_000_000_000);
        const baseline = new BufferTarget();
        const candidate = createExportTarget();
        let highWater = 0;
        let backwardWrite = false;
        candidate.target.on('write', ({ start, end }) => {
            backwardWrite ||= start < highWater;
            highWater = Math.max(highWater, end);
        });
        await mux(format, baseline);
        await mux(format, candidate.target);

        const blob = candidate.toBlob(format.mimeType);
        const digest = bytes => createHash('sha256').update(new Uint8Array(bytes)).digest('hex');
        assert.equal(backwardWrite, true);
        assert.equal(blob.type, format.mimeType);
        assert.equal(blob.size, baseline.buffer.byteLength);
        assert.equal(digest(await blob.arrayBuffer()), digest(baseline.buffer));
    });
}
