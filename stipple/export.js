import {
    ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input,
    Mp4OutputFormat, Output, WebMOutputFormat, QUALITY_HIGH, canEncodeVideo,
} from 'mediabunny';
import { Renderer } from './renderer.js';
import { createSrgbMapper } from './media.js';

export async function probeClip(blob) {
    const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
    try {
        return {
            video: Boolean(await input.getPrimaryVideoTrack()),
            audio: Boolean(await input.getPrimaryAudioTrack()),
        };
    } finally {
        input.dispose();
    }
}

export async function readClipDuration(blob) {
    const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
    try {
        return await input.computeDuration();
    } finally {
        input.dispose();
    }
}

export async function exportClip(blob, settings, signal, onProgress, canvas = document.createElement('canvas')) {
    signal.throwIfAborted();
    const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
    let renderer;
    let conversion;
    let cancellation;
    const cancel = () => { cancellation ??= conversion.cancel().catch(() => {}); };
    try {
        const track = await input.getPrimaryVideoTrack();
        if (!track || !(await track.canDecode())) throw new Error('This browser cannot decode the clip for export.');
        const audio = await input.getPrimaryAudioTrack();
        const [sourceWidth, sourceHeight] = await Promise.all([track.getDisplayWidth(), track.getDisplayHeight()]);
        const width = Math.ceil(sourceWidth / 2) * 2;
        const height = Math.ceil(sourceHeight / 2) * 2;
        renderer = new Renderer(canvas);
        renderer.resize(width, height);

        const options = { width, height, bitrate: QUALITY_HIGH };
        const originalAudioCodec = await audio?.getCodec();
        const mapFrame = createSrgbMapper(await track.getColorSpace());
        const formats = [
            [Mp4OutputFormat, 'avc', 'aac'],
            [WebMOutputFormat, 'vp9', 'opus'],
            [WebMOutputFormat, 'vp8', 'opus'],
        ];
        for (const [Format, codec, audioCodec] of formats) {
            signal.throwIfAborted();
            if (!(await canEncodeVideo(codec, options))) continue;
            // A regular MP4 with a trailing index can be muxed without retaining all
            // encoded samples a second time while the output buffer is growing.
            const format = Format === Mp4OutputFormat ? new Format({ fastStart: false }) : new Format();
            const target = new BufferTarget();
            const output = new Output({ format, target });
            conversion = await Conversion.init({
                input,
                output,
                tracks: 'primary',
                tags: {},
                showWarnings: false,
                audio: { codec: format.getSupportedAudioCodecs().includes(originalAudioCodec) ? originalAudioCodec : audioCodec },
                video: {
                    codec, width, height, fit: 'fill', allowRotationMetadata: false,
                    bitrate: QUALITY_HIGH, keyFrameInterval: 2, frameRate: settings.fps,
                    process(sample) {
                        if (signal.aborted) return null;
                        if (renderer.gl.isContextLost()) throw new Error('Graphics stopped during export. Please try again.');
                        const frame = sample.toVideoFrame();
                        try {
                            renderer.upload(mapFrame?.(frame, width, height) ?? frame);
                            renderer.process(settings);
                            renderer.present();
                            return canvas;
                        } finally {
                            frame.close();
                        }
                    },
                },
            });
            signal.throwIfAborted();
            // Conversion can succeed even if an unsupported audio track was dropped.
            if (!conversion.isValid || !conversion.utilizedTracks.includes(track)
                || (audio && !conversion.utilizedTracks.includes(audio))) {
                await conversion.cancel();
                conversion = null;
                continue;
            }
            conversion.onProgress = onProgress;
            signal.addEventListener('abort', cancel, { once: true });
            try {
                await conversion.execute();
                signal.throwIfAborted();
                return { blob: new Blob([target.buffer], { type: format.mimeType }), ext: format.fileExtension };
            } finally {
                signal.removeEventListener('abort', cancel);
            }
        }
        throw new Error(audio
            ? 'This browser cannot export this clip with its audio. Try a clip with AAC or Opus audio, or a different browser.'
            : 'This browser has no encoder for this clip. Try another browser.');
    } finally {
        await cancellation;
        if (conversion && !['canceled', 'finalized'].includes(conversion.output.state)) {
            await conversion.cancel().catch(() => {});
        }
        renderer?.dispose();
        input.dispose();
    }
}
