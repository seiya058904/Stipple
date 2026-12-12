const videoBitsPerSecond = 12_000_000;

// On cold Chromium starts, hardware discovery can outlast MediaRecorder's
// initial queue. Start discovery during preview, before the recording clock.
// The hint never chooses the codec or gates MediaRecorder compatibility.
export async function prepareEncoder(width, height, fps, config = {}) {
    if (typeof globalThis.VideoEncoder?.isConfigSupported !== 'function') return;
    let timeout;
    try {
        await Promise.race([
            VideoEncoder.isConfigSupported({
                codec: 'avc1.420034', bitrate: videoBitsPerSecond, hardwareAcceleration: 'prefer-hardware',
                ...config, width, height, framerate: fps,
            }),
            new Promise(resolve => { timeout = setTimeout(resolve, 4000); }),
        ]);
    } catch { /* MediaRecorder also works without WebCodecs. */ }
    finally { clearTimeout(timeout); }
}

// File export probes the encoder through Mediabunny with the same High profile.
// A cold probe costs seconds in Chromium, so it should finish while the clip is previewed.
export function prepareExportEncoder(width, height, fps) {
    const even = value => Math.ceil(value / 2) * 2;
    const [w, h] = [even(width), even(height)];
    return prepareEncoder(w, h, fps, {
        codec: w * h > 1920 * 1088 ? 'avc1.640033' : 'avc1.640028', bitrate: 6_000_000, hardwareAcceleration: undefined,
    });
}

const types = [
    'video/mp4;codecs=avc1.420034,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
];

export async function recordCamera(canvas, fps, withAudio, signal, prepareCanvas) {
    signal.throwIfAborted();
    if (typeof MediaRecorder !== 'function' || !canvas.captureStream) {
        throw new Error('Camera recording is unavailable in this browser.');
    }
    const microphone = withAudio ? await navigator.mediaDevices.getUserMedia({ audio: true }) : null;
    let stream;
    const release = () => {
        stream?.getTracks().forEach(track => track.stop());
        microphone?.getTracks().forEach(track => track.stop());
    };
    try {
        signal.throwIfAborted();
        prepareCanvas();
        const manualFrames = typeof globalThis.CanvasCaptureMediaStreamTrack?.prototype.requestFrame === 'function';
        stream = canvas.captureStream(manualFrames ? 0 : fps);
        const videoTrack = stream.getVideoTracks()[0];
        for (const track of microphone?.getAudioTracks() ?? []) stream.addTrack(track);
        const mimeType = types.find(type => MediaRecorder.isTypeSupported(type));
        const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond });
        const chunks = [];
        const stop = () => {
            if (recorder.state !== 'inactive') recorder.stop();
        };
        const cancel = () => { stop(); release(); };
        const done = new Promise((resolve, reject) => {
            recorder.ondataavailable = event => {
                if (event.data.size && !signal.aborted) chunks.push(event.data);
            };
            recorder.onerror = event => reject(event.error ?? new Error('Camera recording stopped unexpectedly.'));
            recorder.onstop = () => {
                if (signal.aborted) {
                    chunks.length = 0;
                    reject(signal.reason);
                    return;
                }
                const type = recorder.mimeType || chunks[0]?.type || 'video/webm';
                resolve({ blob: new Blob(chunks, { type }), ext: type.startsWith('video/mp4') ? '.mp4' : '.webm' });
            };
        }).finally(() => {
            signal.removeEventListener('abort', cancel);
            recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
            chunks.length = 0;
            release();
        });
        recorder.start(500);
        signal.addEventListener('abort', cancel, { once: true });
        return { done, stop, requestFrame: () => { if (manualFrames) videoTrack.requestFrame(); } };
    } catch (error) {
        release();
        throw error;
    }
}
