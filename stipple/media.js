export function typeOf(file) {
    if (file.type.startsWith('video/') || /\.(mp4|m4v|mov|webm|mkv|avi|ogv)$/i.test(file.name)) return 'video';
    if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif|bmp|ico|svg|heic)$/i.test(file.name)) return 'image';
    return null;
}

export function closeSource(source) {
    if (!source) return;
    source.events?.abort();
    source.stream?.getTracks().forEach(track => track.stop());
    source.stream = null;
    if (source.video) {
        source.video.pause();
        source.video.srcObject = null;
        source.video.removeAttribute('src');
        source.video.load();
        source.video.remove();
        source.video = null;
    }
    if (source.url) {
        URL.revokeObjectURL(source.url);
        source.url = null;
    }
    source.image?.close?.();
    source.image = null;
    source.mapFrame = null;
}

// HTML video textures and decoded VideoFrames may take different HDR-to-SDR
// paths in the GPU driver. Use the same color-managed sRGB surface for both.
export function createSrgbMapper(colorSpace) {
    if (colorSpace && !['pq', 'hlg'].includes(colorSpace.transfer)
        && !['bt2020', 'smpte432'].includes(colorSpace.primaries)) return null;
    const surface = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
    const context = surface.getContext('2d', { colorSpace: 'srgb', alpha: false });
    if (!context) return null;
    return (frame, width, height) => {
        if (surface.width !== width || surface.height !== height) {
            surface.width = width;
            surface.height = height;
        }
        context.drawImage(frame, 0, 0, width, height);
        return surface;
    };
}

// Direct HTML-video texture uploads can synchronously copy Android decoder surfaces.
const useVideoCanvas = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

export function previewFrame(source, width, height) {
    if (source.image) return source.image;
    if (!('mapFrame' in source) && useVideoCanvas) source.mapFrame = createSrgbMapper();
    if (!('mapFrame' in source)) {
        let sample;
        try {
            if (typeof VideoFrame === 'function') sample = new VideoFrame(source.video);
            source.mapFrame = createSrgbMapper(sample?.colorSpace);
        } catch {
            source.mapFrame = createSrgbMapper();
        } finally { sample?.close(); }
    }
    return source.mapFrame?.(source.video, width, height) ?? source.video;
}

function waitForFrame(video, signal) {
    signal.throwIfAborted();
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return Promise.resolve();
    return new Promise((resolve, reject) => {
        const listeners = new AbortController();
        function finish(error) {
            listeners.abort();
            signal.removeEventListener('abort', abort);
            if (error) reject(error);
            else resolve();
        }
        const abort = () => finish(signal.reason);
        const options = { signal: listeners.signal };
        signal.addEventListener('abort', abort, { once: true });
        video.addEventListener('loadeddata', () => finish(), options);
        video.addEventListener('canplay', () => finish(), options);
        video.addEventListener('error', () => finish(new Error('This video format or codec could not be opened. Try MP4 or WebM.')), options);
        if (video.error) finish(new Error('This video could not be opened.'));
    });
}

export const demoPath = './demo.mp4';

export async function openSource(kind, signal, file) {
    const source = { kind, file, name: file?.name ?? (kind === 'camera' ? 'Camera' : 'Concrete study'), events: new AbortController() };
    const abort = () => closeSource(source);
    signal.addEventListener('abort', abort, { once: true });
    try {
        signal.throwIfAborted();
        if (kind === 'image') {
            try {
                if (typeof createImageBitmap === 'function') source.image = await createImageBitmap(file);
                else {
                    source.url = URL.createObjectURL(file);
                    source.image = new Image();
                    source.image.src = source.url;
                    await source.image.decode();
                }
            } catch {
                signal.throwIfAborted();
                throw new Error('This image could not be opened. Try PNG, JPEG, or WebP.');
            }
        } else {
            const video = source.video = document.createElement('video');
            video.playsInline = true;
            video.muted = true;
            video.preload = 'auto';
            // Keep Android video attached so its native frame callbacks aren't throttled.
            if (kind === 'camera' || useVideoCanvas) {
                video.className = 'media-feed';
                video.setAttribute('aria-hidden', 'true');
                document.body.append(video);
            }
            if (kind === 'camera') {
                if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires HTTPS or localhost.');
                source.stream = await navigator.mediaDevices.getUserMedia({
                    audio: false,
                    video: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 }, facingMode: 'user' },
                });
                signal.throwIfAborted();
                video.srcObject = source.stream;
                await video.play();
            } else {
                if (file) source.url = URL.createObjectURL(file);
                video.src = source.url ?? demoPath;
                video.load();
            }
            await waitForFrame(video, signal);
            if (kind !== 'camera' && !Number.isFinite(video.duration)) {
                if (file) {
                    const { readClipDuration } = await import('./export.js');
                    source.duration = await readClipDuration(file);
                }
                if (!Number.isFinite(source.duration) || source.duration <= 0) {
                    throw new Error('This clip has no seekable duration. Try an MP4 or WebM file with a complete timeline.');
                }
            }
        }
        signal.throwIfAborted();
        return source;
    } catch (error) {
        closeSource(source);
        throw error;
    } finally {
        signal.removeEventListener('abort', abort);
    }
}

export function mediaSize(source) {
    return source.image ? [source.image.width, source.image.height] : [source.video.videoWidth, source.video.videoHeight];
}

export function timecode(value) {
    const seconds = Math.max(0, Math.floor(value || 0));
    const sec = String(seconds % 60).padStart(2, '0');
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${String(minutes).padStart(2, '0')}:${sec}`;
    return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${sec}`;
}

export function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}
