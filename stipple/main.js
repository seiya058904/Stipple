import { Renderer } from './renderer.js';
import { extractPalette } from './presets.js';
import { fillRange, get, icon, setupControls } from './controls.js';
import { closeSource, demoPath, download, mediaSize, openSource, previewFrame, timecode, typeOf } from './media.js';
import { prepareEncoder, prepareExportEncoder, recordCamera } from './camera-recording.js';

const canvas = get('canvas');
const stage = get('stage');
const compare = get('compare');
const comparison = get('comparison');
const split = get('split');
const seek = get('seek');
const transport = get('transport');
const elapsedTime = get('elapsed');
const durationTime = get('duration');
const cameraDialog = get('camera-dialog');
const sampleFrame = { image: new Image() };
let renderer;
let source;
let uploadedFrame;
let opening;
let job;
let savingFrame;
let animation = 0;
let dirty = false;
let lastSlot = -1;
let stopWatching;
let transportFrame = 0;
let seekFrame = 0;
let seekIntent;
let activeSeek;
let scrub;
let resumeAfterSeek = false;
let splitDrag;
let noticeTimer;
let displayWidth = 0;
let displayHeight = 0;
const canDrop = matchMedia('(min-width: 621px) and (hover: hover) and (pointer: fine)');
const openingStatus = get('opening-status');
const notice = get('notice');

const controls = setupControls((key, previous) => {
    if (key === 'fps' || (key === 'preset' && previous !== controls.settings.fps)) {
        lastSlot = -1;
        if (!scrub && source?.cursor != null && source.video.paused) seekTo(Number(seek.value));
    }
    if (key !== 'fps') schedulePaint(true);
});

function announce(message = '', error = false) {
    clearTimeout(noticeTimer);
    notice.textContent = message;
    notice.classList.toggle('error', error);
    if (message && !error) noticeTimer = setTimeout(() => { notice.textContent = ''; }, 5000);
}

function showOpening() {
    stage.dataset.opening = String(Boolean(opening));
    const message = opening?.message ?? '';
    if (openingStatus.textContent !== message) openingStatus.textContent = message;
}

function stopOpening() {
    if (!opening) return;
    const current = opening;
    opening = null;
    clearTimeout(current.feedback);
    current.abort.abort();
}

function paint() {
    if (!renderer || (!source && uploadedFrame !== sampleFrame)) return;
    if (dirty) renderer.process(controls.settings);
    dirty = false;
    if (job?.recording) {
        renderer.present();
    } else {
        const scale = displayWidth && displayHeight
            ? Math.min(1, displayWidth * devicePixelRatio / renderer.width, displayHeight * devicePixelRatio / renderer.height)
            : 1;
        const comparing = job?.kind !== 'camera' && compare.checked;
        renderer.present(comparing ? Number(split.value) / 100 : 0,
            Math.max(1, Math.round(renderer.width * scale)), Math.max(1, Math.round(renderer.height * scale)));
    }
    job?.capture?.();
}

// A first visit to a process can compile a program or allocate a new plate.
// Stop the failing render loop while leaving source replacement and retry available.
function previewPaint() {
    try {
        paint();
    } catch (error) {
        if (renderer?.gl.isContextLost()) return;
        if (job?.kind === 'camera') abortJob();
        if (source?.kind === 'camera') closeCamera();
        else source?.video?.pause();
        announce(error.message || 'Preview failed. Try a different print.', true);
    }
}

function schedulePaint(process = false) {
    if (!renderer || (!source && uploadedFrame !== sampleFrame)) return;
    dirty ||= process;
    if (!animation) animation = requestAnimationFrame(() => {
        animation = 0;
        previewPaint();
    });
}

function upload(current = source) {
    const [width, height] = mediaSize(current);
    if (!width || !height) return false;
    renderer.resize(width, height);
    renderer.upload(previewFrame(current, width, height));
    uploadedFrame = current;
    dirty = true;
    return true;
}

function clipDuration(current) {
    return Number.isFinite(current.video.duration) ? current.video.duration : current.duration;
}

function updateTransport() {
    const current = source;
    if (!current?.video || current.kind === 'camera') return;
    const total = clipDuration(current);
    if (!Number.isFinite(total)) return;
    const target = seekIntent?.time ?? current.cursor ?? current.video.currentTime;
    const durationChanged = Number(seek.max) !== total;
    if (durationChanged) seek.max = total;
    const moved = Math.abs(seek.valueAsNumber - target) >= 0.0005;
    if (moved) seek.value = target;
    const second = Math.floor(target);
    if (current.elapsedSecond !== second || durationChanged || current.labeledSeek !== seekIntent) {
        const elapsed = timecode(second);
        const duration = timecode(total);
        if (elapsedTime.textContent !== elapsed) elapsedTime.textContent = elapsed;
        if (durationTime.textContent !== duration) durationTime.textContent = duration;
        const fraction = seekIntent ? `.${String(Math.floor(target * 1000 + 0.00001) % 1000).padStart(3, '0')}` : '';
        seek.setAttribute('aria-valuetext', `${elapsed}${fraction} of ${duration}`);
        current.elapsedSecond = second;
        current.labeledSeek = seekIntent;
    }
    if (durationChanged || moved || seekIntent) fillRange(seek);
}

function watchTransport() {
    if (transportFrame || !source?.video || source.kind === 'camera' || source.video.paused || document.hidden) return;
    transportFrame = requestAnimationFrame(() => {
        transportFrame = 0;
        updateTransport();
        watchTransport();
    });
}

function stopTransport() {
    cancelAnimationFrame(transportFrame);
    transportFrame = 0;
}

function isSeeking() {
    return Boolean(scrub || seekIntent || source?.video?.seeking);
}

function updateFrameActions() {
    get('png').disabled = Boolean(!source || !renderer || job || savingFrame || isSeeking());
}

function queueSeek() {
    if (!seekFrame && !source?.video?.seeking) seekFrame = requestAnimationFrame(applySeek);
}

function applySeek() {
    seekFrame = 0;
    const current = source;
    if (!current?.video || current.video.seeking || !seekIntent) return;
    const { video } = current;
    const { time, precise } = seekIntent;
    const duration = clipDuration(current);
    // The native range rounds to a millisecond. Keep output-frame keyboard steps on their boundary.
    const fps = precise && video.paused ? controls.settings.fps : 0;
    const position = Math.min(time, Math.max(0, duration - 0.001));
    const slot = fps ? Math.floor((position + 0.0005) * fps) / fps : null;
    const target = slot ?? position;
    activeSeek = { intent: seekIntent, slot, fps };
    if (Math.abs(video.currentTime - target) < 0.00001) finishSeek(current);
    else video.currentTime = target;
}

function alignPausedFrame(current, slot, fps) {
    if (!current.video.paused || typeof VideoFrame !== 'function') return false;
    let sample;
    try {
        // Export retains the first source frame starting in each output slot.
        // Native seeking returns the frame already covering the slot boundary.
        sample = new VideoFrame(current.video);
        const start = sample.timestamp / 1e6;
        const next = (sample.timestamp + sample.duration) / 1e6;
        if (sample.duration && start < slot - 0.00001 && next >= slot - 0.00001
            && next < slot + 1 / fps - 0.00001 && next < clipDuration(current) - 0.00001) {
            current.video.currentTime = next + 0.00001;
            return true;
        }
    } catch { /* Native seeking remains available when frame metadata is inaccessible. */ }
    finally { sample?.close(); }
    return false;
}

function finishSeek(current) {
    const { video } = current;
    const isLatest = activeSeek && activeSeek.intent === seekIntent;
    if (isLatest && activeSeek.slot !== null) {
        const { slot, fps } = activeSeek;
        activeSeek.slot = null;
        if (alignPausedFrame(current, slot, fps)) return;
    }
    lastSlot = -1;
    if ((isLatest || scrub || !seekIntent) && renderer && video.readyState >= 2 && upload()) schedulePaint();
    if (isLatest) {
        current.cursor = video.paused ? seekIntent.time : null;
        seekIntent = null;
    }
    activeSeek = null;
    if (seekIntent) queueSeek();
    else if (resumeAfterSeek) {
        resumeAfterSeek = false;
        if (!job) playCurrent(current, false);
        else setPlaybackIcon();
    }
    updateTransport();
    updateFrameActions();
}

function updateUI() {
    const ready = Boolean(source && renderer);
    const camera = source?.kind === 'camera';
    const video = ready && !camera && Boolean(source.video);
    const busy = Boolean(job);
    stage.dataset.sourceState = !renderer ? 'unavailable' : ready ? 'ready' : 'empty';
    get('empty').hidden = Boolean(source);
    get('empty-caption').textContent = canDrop.matches ? 'Drop a video or image' : 'Open a video or image';
    showOpening();
    get('source-hint').hidden = !ready;
    transport.hidden = !video;
    get('live').hidden = !ready || !camera;
    get('source-info').hidden = !source;
    if (source) {
        const [width, height] = mediaSize(source);
        get('media').style.setProperty('--ratio', width / height);
        get('filename').textContent = source.name;
        get('dimensions').textContent = `${width} × ${height}`;
    } else {
        get('media').style.removeProperty('--ratio');
        if (renderer && uploadedFrame !== sampleFrame && sampleFrame.image.naturalWidth) {
            upload(sampleFrame);
            const { width, height } = get('media').getBoundingClientRect();
            displayWidth = width;
            displayHeight = height;
            paint();
        }
    }
    const previewReady = ready || Boolean(renderer && uploadedFrame === sampleFrame);
    get('poster').hidden = previewReady || Boolean(source);
    canvas.hidden = !previewReady;
    for (const id of ['open', 'file', 'empty-open', 'hint-open', 'demo']) get(id).disabled = busy || !renderer;
    get('camera').disabled = (busy || !renderer) && !camera && opening?.kind !== 'camera';
    get('camera').setAttribute('aria-pressed', camera || opening?.kind === 'camera');
    get('camera-label').textContent = camera ? 'Close camera' : opening?.kind === 'camera' ? 'Cancel camera' : 'Camera';
    updateFrameActions();
    get('clear').disabled = busy && !camera;
    get('export').disabled = !ready || Boolean(opening) || (!video && !camera) || (busy && !job.stop);
    get('export-label').textContent = job?.stop ? 'Finish recording' : camera ? 'Record video' : 'Export video';
    get('export-compact').textContent = job?.stop ? 'Finish' : camera ? 'Record' : 'Export';
    get('export').querySelector('use').setAttribute('href', job?.stop ? '#stop' : camera ? '#camera-icon' : '#download');
    get('export').setAttribute('aria-busy', String(busy && !job.stop));
    get('cancel').disabled = !busy || job.abort.signal.aborted;
    get('play').disabled = busy;
    get('audio').disabled = busy || source?.kind === 'demo';
    seek.disabled = busy;
    compare.disabled = !previewReady || job?.kind === 'camera';
    comparison.hidden = compare.disabled || !compare.checked;
    if (comparison.hidden) endSplitDrag();
    get('export-progress').hidden = !busy;
    controls.setAvailability(busy || !previewReady, previewReady, !source?.video);
}

function wantsPlayback() {
    const video = source?.video;
    return scrub ? scrub.resume : resumeAfterSeek || Boolean(video && !video.paused && !video.ended);
}

function setPlaybackIcon() {
    const playing = wantsPlayback();
    transport.toggleAttribute('data-playing', playing);
    get('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
    get('play').querySelector('use').setAttribute('href', playing ? '#pause' : '#play-icon');
    get('audio').setAttribute('aria-label', source?.video?.muted ? 'Unmute' : 'Mute');
    get('audio').querySelector('use').setAttribute('href', source?.video?.muted ? '#muted' : '#audio-icon');
}

function playCurrent(current, restart = true) {
    const { video, events } = current;
    if (restart && current.cursor >= clipDuration(current) - 0.001 && !video.ended) video.currentTime = 0;
    current.cursor = null;
    void video.play().catch(error => {
        if (!events.signal.aborted && error.name !== 'AbortError') announce('Playback could not start.', true);
        setPlaybackIcon();
    });
    setPlaybackIcon();
}

function restorePlayback(current) {
    if (scrub) scrub.resume = true;
    else if (isSeeking()) resumeAfterSeek = true;
    else playCurrent(current, false);
    setPlaybackIcon();
}

function watchVideo(current) {
    const video = current.video;
    if (stopWatching || video.paused || document.hidden) return;
    let pending;
    const native = current.kind !== 'camera' && 'requestVideoFrameCallback' in video;
    function nextFrame(_now, metadata) {
        if (source !== current || video.paused || video.ended || document.hidden) {
            stopWatching = null;
            return;
        }
        const t = metadata?.mediaTime ?? video.currentTime;
        const slot = Math.floor(t * controls.settings.fps + 0.0001);
        if (renderer && !video.seeking && slot !== lastSlot && upload()) {
            lastSlot = slot;
            if (animation) cancelAnimationFrame(animation);
            animation = 0;
            previewPaint();
        }
        if (stopWatching) requestNext();
    }
    function requestNext() {
        pending = native ? video.requestVideoFrameCallback(nextFrame) : requestAnimationFrame(nextFrame);
    }
    stopWatching = () => {
        if (native) video.cancelVideoFrameCallback(pending);
        else cancelAnimationFrame(pending);
        stopWatching = null;
    };
    requestNext();
}

function attachSource(current) {
    if (!current.video) return;
    const { video, events } = current;
    const options = { signal: events.signal };
    video.addEventListener('play', () => {
        if (video.paused) return;
        current.cursor = null;
        resumeAfterSeek = false;
        setPlaybackIcon();
        watchVideo(current);
        watchTransport();
    }, options);
    for (const event of ['pause', 'ended']) {
        video.addEventListener(event, () => {
            if (!video.paused && !video.ended) return;
            stopWatching?.();
            stopTransport();
            setPlaybackIcon();
            updateTransport();
        }, options);
    }
    video.addEventListener('timeupdate', () => { if (!transportFrame && !video.seeking) updateTransport(); }, options);
    video.addEventListener('durationchange', () => updateTransport(), options);
    video.addEventListener('volumechange', setPlaybackIcon, options);
    video.addEventListener('seeking', updateFrameActions, options);
    video.addEventListener('seeked', () => finishSeek(current), options);
    video.addEventListener('resize', () => {
        if (!renderer || video.readyState < 2) return;
        try {
            if (upload()) schedulePaint();
            updateUI();
        } catch (error) { failSource(error.message); }
    }, options);
    video.addEventListener('error', () => {
        failSource('The browser stopped decoding this video. Try reopening the file.');
    }, options);
    current.stream?.getVideoTracks().forEach(track => track.addEventListener('ended', () => {
        closeCamera();
        announce('Camera disconnected.', true);
    }, options));
    watchVideo(current);
    watchTransport();
}

function releaseCurrent({ clearRenderer = true } = {}) {
    stopWatching?.();
    stopTransport();
    cancelAnimationFrame(animation);
    cancelAnimationFrame(seekFrame);
    animation = seekFrame = 0;
    seekIntent = activeSeek = scrub = undefined;
    resumeAfterSeek = false;
    transport.removeAttribute('data-scrubbing');
    endSplitDrag();
    closeSource(source);
    source = null;
    lastSlot = -1;
    dirty = false;
    if (clearRenderer) {
        renderer?.clear();
        uploadedFrame = null;
    }
}

function clearCurrent() {
    stopOpening();
    abortJob();
    if (cameraDialog.open) cameraDialog.close('cancel');
    releaseCurrent();
    updateUI();
    announce();
}

function closeCamera() {
    if (job?.kind === 'camera' && !job.pendingPermission && !job.abort.signal.aborted) {
        // Release the camera promptly, but keep the capture canvas at its
        // recording size until MediaRecorder has delivered its last chunk.
        job.closeCamera = true;
        job.stop?.();
        stopWatching?.();
        source.stream?.getTracks().forEach(track => track.stop());
        source.stream = null;
        if (job.recording) return;
    } else abortJob();
    if (cameraDialog.open) cameraDialog.close('cancel');
    releaseCurrent();
    updateUI();
}

function failSource(message) {
    if (source?.kind === 'camera') closeCamera();
    else {
        releaseCurrent();
        updateUI();
    }
    announce(message, true);
}

async function choose(kind, file) {
    if (!renderer || job) return;
    stopOpening();
    const request = opening = { kind, abort: new AbortController() };
    const { signal } = request.abort;
    request.feedback = setTimeout(() => {
        request.message = kind === 'camera' ? 'Waiting for camera…' : kind === 'demo' ? 'Opening sample…' : 'Opening file…';
        showOpening();
    }, 180);
    updateUI();
    announce();
    let next;
    let changedRenderer = false;
    let focusPreview = false;
    try {
        next = await openSource(kind, signal, file);
        signal.throwIfAborted();
        if (!renderer) throw new Error('The preview is still restoring. Try opening the source again.');
        const [width, height] = mediaSize(next);
        if (!width || !height) throw new Error('This source does not contain a picture.');
        if (Math.max(width, height) > renderer.maxSize) {
            throw new Error(`This device supports frames up to ${renderer.maxSize} pixels per side.`);
        }
        changedRenderer = true;
        upload(next);
        renderer.process(controls.settings);
        releaseCurrent({ clearRenderer: false });
        source = next;
        const media = get('media');
        media.style.setProperty('--ratio', width / height);
        const { width: previewWidth, height: previewHeight } = media.getBoundingClientRect();
        displayWidth = previewWidth;
        displayHeight = previewHeight;
        paint();
        attachSource(source);
        if (kind === 'camera') source.encoderReady = prepareEncoder(width, height, controls.settings.fps);
        else if (source.video) void prepareExportEncoder(width, height, controls.settings.fps);
        focusPreview = get('empty').contains(document.activeElement);
        if (kind === 'video') void source.video.play().catch(() => {});
    } catch (error) {
        if (next === source && next) releaseCurrent();
        else {
            closeSource(next);
            if (changedRenderer && renderer) {
                try {
                    if (source && upload()) paint();
                    else renderer.clear();
                } catch { releaseCurrent(); }
            }
        }
        if (signal.aborted) return;
        const permissionError = error.name === 'NotAllowedError' ? 'Camera permission was denied. Allow access in your browser and try again.'
            : error.name === 'NotFoundError' ? 'No camera was found.'
                : error.name === 'NotReadableError' ? 'The camera is busy or could not be started.' : error.message;
        announce(permissionError || 'The source could not be opened.', true);
    } finally {
        clearTimeout(request.feedback);
        if (opening === request) {
            opening = null;
            updateUI();
            updateTransport();
            setPlaybackIcon();
            if (focusPreview) get(source?.video && kind !== 'camera' ? 'play' : 'hint-open').focus({ preventScroll: true });
        }
    }
}

function chooseFile(file) {
    if (!file || job) return;
    const kind = typeOf(file);
    if (kind) void choose(kind, file);
    else {
        stopOpening();
        updateUI();
        announce('Choose a video or image file, such as MP4, WebM, PNG, or JPEG.', true);
    }
}

const filename = (current, suffix) => {
    const stem = current.file?.name.replace(/\.[^.]+$/, '') || (current.kind === 'camera' ? 'camera' : 'sample');
    return `${stem}-stipple${suffix}`;
};

function png() {
    if (!source || !renderer || job || savingFrame || isSeeking()) return;
    const current = source;
    const active = savingFrame = {};
    updateFrameActions();
    function finish(blob) {
        if (savingFrame !== active) return;
        savingFrame = null;
        updateFrameActions();
        if (blob) {
            download(blob, filename(current, '.png'));
            if (source === current && !opening && !job) announce('PNG download started.');
        } else if (source === current) announce('This frame could not be saved. Try again.', true);
    }
    try {
        if (dirty) renderer.process(controls.settings);
        dirty = false;
        try {
            renderer.present();
            canvas.toBlob(finish, 'image/png');
        } finally {
            paint();
        }
    } catch { finish(null); }
}

function autoPalette() {
    if (!renderer || job || (!source && uploadedFrame !== sampleFrame)) return;
    try {
        const pixels = renderer.sampleSource(96);
        controls.setPalette(extractPalette(pixels, controls.settings.colors.length));
        announce('Palette sampled.');
    } catch (error) {
        announce(error.message || 'The frame could not be sampled.', true);
    }
}

function setProgress(phase, status, value = null, suffix = '') {
    const row = get('export-progress');
    if (row.dataset.phase !== phase) row.dataset.phase = phase;
    if (get('export-status').textContent !== status) get('export-status').textContent = status;
    if (get('percentage').textContent !== suffix) get('percentage').textContent = suffix;
    const progress = get('progress');
    if (value === null) progress.removeAttribute('value');
    else if (!progress.hasAttribute('value') || progress.value !== value) progress.value = value;
}

function abortJob() {
    if (!job) return false;
    job.capture = null;
    job.stop = null;
    job.abort.abort();
    if (!job.pendingPermission) return false;
    job = null;
    return true;
}

function restoreExportFocus(active) {
    const focused = document.activeElement;
    if (focused === get('cancel') || (active?.returnFocus && focused === document.body)) {
        get(get('export').disabled ? 'camera' : 'export').focus({ preventScroll: true });
    }
}

async function runExport(withAudio) {
    const current = source;
    if (!current?.video || !renderer || opening || job) return;
    const camera = current.kind === 'camera';
    const resume = !camera && wantsPlayback();
    const active = job = {
        kind: camera ? 'camera' : 'clip',
        abort: new AbortController(),
        pendingPermission: camera,
        returnFocus: document.activeElement === get('export'),
    };
    const { signal } = active.abort;
    const settings = { ...controls.settings, colors: [...controls.settings.colors] };
    announce();
    setProgress('preparing', camera ? 'Preparing recording…' : 'Preparing export…');
    updateUI();
    if (active.returnFocus) get('cancel').focus({ preventScroll: true });
    let timer;
    try {
        let result;
        if (camera) {
            schedulePaint();
            await current.encoderReady;
            signal.throwIfAborted();
            if (withAudio) setProgress('preparing', 'Waiting for microphone…');
            const recording = await recordCamera(canvas, settings.fps, withAudio, signal, () => {
                if (!renderer) throw new Error('Graphics stopped during recording. Try again.');
                if (dirty) renderer.process(settings);
                dirty = false;
                renderer.present();
            });
            if (signal.aborted) {
                await recording.done;
                signal.throwIfAborted();
            }
            active.pendingPermission = false;
            active.recording = true;
            active.capture = recording.requestFrame;
            function prepareSaving() {
                active.stop = null;
                active.capture = null;
                clearInterval(timer);
                setProgress('saving', 'Saving recording…');
                updateUI();
            }
            active.stop = () => {
                prepareSaving();
                recording.stop();
            };
            const start = performance.now();
            const refresh = () => setProgress('recording', 'Recording camera', null, timecode((performance.now() - start) / 1000));
            refresh();
            updateUI();
            paint();
            timer = setInterval(refresh, 250);
            result = await recording.done;
            active.recording = false;
            schedulePaint();
            signal.throwIfAborted();
            if (active.stop) prepareSaving();
            if (!result.blob.size) throw new Error('This recording did not contain any frames.');
            const { probeClip } = await import('./export.js');
            const tracks = await probeClip(result.blob);
            if (!tracks.video) throw new Error('The browser saved no camera frames. Try recording again.');
            if (withAudio && !tracks.audio) throw new Error('The browser saved no microphone audio. Check the microphone and try again.');
        } else {
            current.video.pause();
            const blob = current.file ?? await fetch(demoPath, { signal }).then(response => {
                if (!response.ok) throw new Error('The sample clip could not be loaded.');
                return response.blob();
            });
            signal.throwIfAborted();
            result = await renderClip(blob, settings, signal, value => {
                if (signal.aborted) return;
                if (value >= 1) setProgress('saving', 'Saving video…', 1, '100%');
                else {
                    const percent = Math.min(99, Math.round(value * 100));
                    setProgress('exporting', 'Exporting video…', percent / 100, `${percent}%`);
                }
            });
        }
        signal.throwIfAborted();
        if (!result.blob.size) throw new Error('This recording did not contain any frames.');
        download(result.blob, filename(current, result.ext));
        announce('Video download started.');
    } catch (error) {
        if (job === active) {
            if (signal.aborted) announce(camera ? 'Recording canceled.' : 'Export canceled.');
            else if (camera && error.name === 'NotAllowedError') {
                announce('Microphone permission was denied. Allow access or turn off microphone audio and retry.', true);
            } else if (camera && ['NotFoundError', 'NotReadableError'].includes(error.name)) {
                announce('The microphone is unavailable. Check your device or record without audio.', true);
            } else announce(error.message || 'The video could not be saved.', true);
        }
    } finally {
        clearInterval(timer);
        if (job === active) {
            job = null;
            if (active.closeCamera && current === source) releaseCurrent();
            if (resume && current === source && !document.hidden && renderer) restorePlayback(current);
            updateUI();
            schedulePaint();
            restoreExportFocus(active);
        }
    }
}

async function renderClip(blob, settings, signal, onProgress) {
    signal.throwIfAborted();
    let worker;
    if (typeof Worker === 'function' && typeof OffscreenCanvas === 'function') {
        try { worker = new Worker(new URL('./export-worker.js', import.meta.url), { type: 'module' }); }
        catch { /* Workers can be unavailable in embedded or restricted browsing contexts. */ }
    }
    if (worker) {
        let abort;
        let processing = false;
        try {
            const result = await new Promise((resolve, reject) => {
                abort = () => reject(signal.reason);
                signal.addEventListener('abort', abort, { once: true });
                worker.onmessage = ({ data }) => {
                    if (data.type === 'progress') {
                        processing = true;
                        onProgress(data.value);
                    }
                    else if (data.type === 'error') reject(new Error(data.message));
                    else resolve(data.result);
                };
                worker.onerror = worker.onmessageerror = event => {
                    event.preventDefault();
                    if (processing) reject(new Error('Export stopped unexpectedly. Try exporting again.'));
                    else resolve(null);
                };
                worker.postMessage({ blob, settings });
            });
            if (result) return result;
        } finally {
            signal.removeEventListener('abort', abort);
            worker.terminate();
        }
    }
    const { exportClip } = await import('./export.js');
    return exportClip(blob, settings, signal, onProgress);
}

function bootRenderer() {
    try {
        renderer = new Renderer(canvas);
        uploadedFrame = null;
        if (source && upload()) {
            paint();
            if (source.video) watchVideo(source);
        }
        updateUI();
        return true;
    } catch (error) {
        renderer = null;
        updateUI();
        announce(error.message, true);
        return false;
    }
}

for (const id of ['open', 'empty-open', 'hint-open']) get(id).onclick = () => get('file').click();
get('file').onchange = event => {
    chooseFile(event.target.files[0]);
    event.target.value = '';
};
get('demo').onclick = () => void choose('demo');
get('clear').onclick = () => {
    const focused = document.activeElement === get('clear');
    if (source?.kind === 'camera') closeCamera();
    else clearCurrent();
    if (focused) get(job ? 'cancel' : 'empty-open').focus({ preventScroll: true });
};
get('camera').onclick = () => {
    if (source?.kind === 'camera') closeCamera();
    else if (opening?.kind === 'camera') {
        stopOpening();
        updateUI();
    } else void choose('camera');
};
get('play').onclick = () => {
    if (!source?.video || job) return;
    if (scrub) scrub.resume = !scrub.resume;
    else if (resumeAfterSeek) resumeAfterSeek = false;
    else if (!source.video.paused && !source.video.ended) source.video.pause();
    else if (isSeeking()) resumeAfterSeek = true;
    else playCurrent(source);
    setPlaybackIcon();
};
get('audio').onclick = () => { source.video.muted = !source.video.muted; };
function seekTo(position, precise = true) {
    if (!source?.video || source.kind === 'camera' || job) return;
    const time = Math.max(0, Math.min(clipDuration(source), position));
    seekIntent = { time, precise };
    updateTransport();
    updateFrameActions();
    queueSeek();
}

function endScrub(event) {
    if (!scrub || (event?.pointerId != null && event.pointerId !== scrub.pointerId)) return;
    const { resume } = scrub;
    scrub = undefined;
    transport.removeAttribute('data-scrubbing');
    if (!job && source?.video) {
        resumeAfterSeek = resume;
        seekTo(Number(seek.value));
    }
    setPlaybackIcon();
    updateFrameActions();
}

seek.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0 || !source?.video || seek.disabled || scrub) return;
    scrub = { pointerId: event.pointerId, resume: wantsPlayback() };
    resumeAfterSeek = false;
    source.video.pause();
    transport.setAttribute('data-scrubbing', '');
    updateFrameActions();
};
seek.oninput = () => seekTo(Number(seek.value), !scrub);
seek.addEventListener('lostpointercapture', endScrub);
seek.onkeydown = event => {
    if (!source?.video || job || scrub || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) return;
    resumeAfterSeek = false;
    source.video.pause();
    setPlaybackIcon();
    if (!event.key.startsWith('Arrow')) return;
    event.preventDefault();
    const direction = event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 1;
    const fps = controls.settings.fps;
    const frame = Math.round(Number(seek.value) * fps);
    seekTo((frame + direction) / fps);
};
seek.title = 'Seek · Left and right arrows step one output frame';
seek.setAttribute('aria-description', 'Left and right arrows pause and step one output frame.');
get('play').setAttribute('aria-keyshortcuts', 'Space');
get('play').title = 'Play or pause (Space)';
compare.setAttribute('aria-keyshortcuts', 'C');
compare.parentElement.title = 'Compare with original (C)';
document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey
        || cameraDialog.open || event.target.closest?.('input, button, a, textarea, select, summary, [contenteditable]')) return;
    if (event.code === 'Space' && source?.video && source.kind !== 'camera' && !job) {
        event.preventDefault();
        get('play').click();
    } else if (event.key.toLowerCase() === 'c' && !compare.disabled) {
        compare.click();
    }
});
function endSplitDrag(event) {
    const drag = splitDrag;
    if (!drag || (event?.pointerId != null && event.pointerId !== drag.id)) return;
    if (event?.type === 'pointerup') {
        const tapped = Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6;
        if (drag.moved || (tapped && !drag.grabbed)) moveSplit(drag, event.clientX);
    }
    splitDrag = undefined;
    comparison.removeAttribute('data-dragging');
    if (comparison.hasPointerCapture(drag.id)) comparison.releasePointerCapture(drag.id);
}

function updateSplit() {
    comparison.style.setProperty('--split', `${split.value}%`);
    split.setAttribute('aria-valuetext', `${split.value}% original`);
    schedulePaint();
}

function moveSplit(drag, x) {
    const previous = split.value;
    split.value = 100 * (x - drag.left + drag.offset) / drag.width;
    if (split.value !== previous) updateSplit();
}

compare.oninput = () => {
    comparison.hidden = compare.disabled || !compare.checked;
    if (comparison.hidden) endSplitDrag();
    schedulePaint();
};
comparison.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0 || splitDrag) return;
    const touch = event.pointerType === 'touch';
    if (!touch) {
        event.preventDefault();
        split.focus({ preventScroll: true });
    }
    comparison.setPointerCapture(event.pointerId);
    const { left, width } = comparison.getBoundingClientRect();
    const distance = left + width * split.valueAsNumber / 100 - event.clientX;
    const grabbed = Math.abs(distance) <= 22;
    splitDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, left, width,
        touch, grabbed, offset: grabbed ? distance : 0 };
    if (grabbed || !touch) comparison.setAttribute('data-dragging', '');
    if (!touch && !grabbed) moveSplit(splitDrag, event.clientX);
};
comparison.onpointermove = event => {
    const drag = splitDrag;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = Math.abs(event.clientX - drag.x);
    // A vertical swipe can start anywhere on the image without moving the split.
    if (drag.touch && !drag.moved && (dx < 6 || dx <= Math.abs(event.clientY - drag.y))) return;
    drag.moved = true;
    comparison.setAttribute('data-dragging', '');
    moveSplit(drag, event.clientX);
};
comparison.addEventListener('lostpointercapture', endSplitDrag);
split.onkeydown = event => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    split.valueAsNumber += event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 1;
    updateSplit();
};
split.oninput = updateSplit;
updateSplit();
for (const event of ['pointerup', 'pointercancel', 'blur']) {
    window.addEventListener(event, endScrub);
    window.addEventListener(event, endSplitDrag);
}
get('png').onclick = png;
get('extract').onclick = autoPalette;
get('export').onclick = () => {
    if (get('export').disabled || !source) return;
    if (job?.stop) job.stop();
    else if (source.kind === 'camera') {
        cameraDialog.returnValue = '';
        cameraDialog.showModal();
    } else void runExport();
};
cameraDialog.onclose = () => {
    if (cameraDialog.returnValue === 'record' && source?.kind === 'camera') void runExport(get('microphone').checked);
};
get('cancel').onclick = () => {
    const active = job;
    if (!active || active.abort.signal.aborted) return;
    active.returnFocus ||= document.activeElement === get('cancel');
    setProgress('canceling', 'Canceling…');
    const canceledImmediately = abortJob();
    updateUI();
    if (canceledImmediately) {
        schedulePaint();
        announce('Recording canceled.');
        restoreExportFocus(active);
    }
};

const hasFiles = event => event.dataTransfer?.types.includes('Files');
function clearDrag() { stage.classList.remove('dragging'); }
for (const name of ['dragover', 'drop']) document.addEventListener(name, event => {
    if (hasFiles(event)) event.preventDefault();
});
function showDrag(event) {
    if (!hasFiles(event)) return;
    event.dataTransfer.dropEffect = job || !renderer ? 'none' : 'copy';
    stage.classList.toggle('dragging', !job && Boolean(renderer));
}
stage.addEventListener('dragenter', showDrag);
stage.addEventListener('dragover', showDrag);
stage.addEventListener('dragleave', event => {
    if (stage.contains(event.relatedTarget)) return;
    const { left, top, right, bottom } = stage.getBoundingClientRect();
    if (event.clientX <= left || event.clientX >= right || event.clientY <= top || event.clientY >= bottom) clearDrag();
});
stage.addEventListener('drop', event => {
    clearDrag();
    chooseFile(event.dataTransfer?.files[0]);
});
document.addEventListener('drop', clearDrag);
window.addEventListener('blur', clearDrag);
canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    renderer = null;
    stopOpening();
    stopWatching?.();
    abortJob();
    updateUI();
    announce('Graphics paused. Waiting for the browser to restore the preview.', true);
});
canvas.addEventListener('webglcontextrestored', () => {
    if (bootRenderer()) announce('Preview restored.');
});
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        // Background tabs stop presenting frames while the microphone can keep running.
        if (job?.kind === 'camera') {
            if (job.stop) job.stop();
            else if (job.pendingPermission) { abortJob(); updateUI(); }
        }
        stopWatching?.();
        stopTransport();
        endScrub();
        endSplitDrag();
    }
    else if (source?.video) {
        watchVideo(source);
        watchTransport();
    }
});
window.addEventListener('pagehide', event => {
    if (!event.persisted) clearCurrent();
    else if (source?.kind === 'camera') closeCamera();
    else if (opening?.kind === 'camera') {
        stopOpening();
        updateUI();
    }
});

new ResizeObserver(([entry]) => {
    displayWidth = entry.contentRect.width;
    displayHeight = entry.contentRect.height;
    schedulePaint();
}).observe(canvas);
window.addEventListener('resize', () => schedulePaint());

canDrop.addEventListener('change', updateUI);
bootRenderer();
sampleFrame.image.src = './sample-frame.webp';
void sampleFrame.image.decode().then(() => {
    if (source) return;
    try {
        updateUI();
    } catch (error) {
        renderer = null;
        updateUI();
        announce(error.message, true);
    }
}, () => {});
