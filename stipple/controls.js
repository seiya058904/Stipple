import { controls, drawPresetTile, presets, sortedColors } from './presets.js';

export const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
export const get = id => document.getElementById(id);
export const fillRange = input => {
    const fraction = (+input.value - +input.min) / (+input.max - +input.min || 1);
    input.style.setProperty('--fill', fraction);
};

function setupSettingDrag(track, input) {
    let drag;

    function apply(clientX) {
        if (input.disabled) return;
        const previous = input.value;
        const ratio = Math.max(0, Math.min(1, (clientX - drag.left + drag.offset) / drag.width));
        input.valueAsNumber = Number(input.min) + ratio * (Number(input.max) - Number(input.min));
        if (input.value !== previous) input.dispatchEvent(new Event('input', { bubbles: true }));
    }

    track.onpointerdown = event => {
        if (!event.isPrimary || event.button !== 0 || input.disabled || drag) return;
        const { left, width } = track.getBoundingClientRect();
        const thumb = parseFloat(getComputedStyle(input).getPropertyValue('--thumb'));
        const ratio = (input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min));
        const start = left + thumb / 2;
        const travel = Math.max(1, width - thumb);
        const distance = start + ratio * travel - event.clientX;
        const touch = event.pointerType === 'touch';
        const grabbed = Math.abs(distance) <= (touch ? 15 : 9);
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, touch, grabbed,
            left: start, width: travel, offset: grabbed ? distance : 0 };
        track.setPointerCapture(event.pointerId);
        if (!touch) {
            event.preventDefault();
            input.focus({ preventScroll: true });
            if (!grabbed) apply(event.clientX);
        }
        if (grabbed || !touch) track.setAttribute('data-dragging', '');
    };
    track.onpointermove = event => {
        if (!drag || drag.id !== event.pointerId) return;
        const dx = Math.abs(event.clientX - drag.x);
        // Let the browser own vertical scrolling until there is a horizontal gesture.
        if (drag.touch && !drag.moved && (dx < 6 || dx <= Math.abs(event.clientY - drag.y))) return;
        drag.moved = true;
        track.setAttribute('data-dragging', '');
        apply(event.clientX);
    };
    function finish(event) {
        if (!drag || drag.id !== event.pointerId) return;
        if (event.type === 'pointerup') {
            const tap = Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6;
            if (drag.moved || (tap && !drag.grabbed)) apply(event.clientX);
        }
        drag = null;
        track.removeAttribute('data-dragging');
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) track.addEventListener(type, finish);
}

export function setupControls(onChange) {
    let presetIndex = 0;
    const variations = presets.map(copyPreset);
    let settings = variations[0];
    let locked = false;
    const reset = get('reset');
    const addColor = get('add-color');

    function copyPreset(preset) {
        return { ...preset, colors: [...preset.colors] };
    }

    const presetButtons = presets.map((preset, i) => {
        const button = document.createElement('button');
        button.className = 'preset';
        button.innerHTML = `<canvas width="240" height="180" aria-hidden="true"></canvas><strong>${preset.name}</strong>`;
        button.title = preset.label;
        drawPresetTile(button.firstElementChild, preset);
        button.onclick = () => select(i);
        get('presets').append(button);
        return button;
    });
    const sliders = controls.map(control => {
        const { key, label, min, max, step } = control;
        const row = document.createElement('div');
        row.className = 'setting';
        row.innerHTML = `<label for="${key}">${label}</label><output for="${key}"></output>
            <div class="setting-track"><input class="range" type="range" id="${key}" min="${min}" max="${max}" step="${step}"></div>`;
        get('sliders').append(row);
        const input = get(key);
        setupSettingDrag(input.parentElement, input);
        const value = row.querySelector('output');
        value.setAttribute('aria-live', 'off');
        const slider = { ...control, input, value, row };
        input.oninput = () => {
            const previous = settings[key];
            const next = Number(input.value);
            if (locked || next === previous) return;
            settings[key] = next;
            showValue(slider);
            updateReset();
            onChange(key, previous);
        };
        return slider;
    });

    const colorList = get('colors');
    const swatchList = get('palette-swatches');
    const swatches = Array.from({ length: 4 }, () => {
        const chip = document.createElement('span');
        swatchList.append(chip);
        return chip;
    });
    const colorEntries = swatches.map((_, i) => {
        const item = document.createElement('div');
        item.className = 'color-entry';
        item.innerHTML = `<input type="color" aria-label="Palette color ${i + 1}"><code></code><button class="button ghost icon-button" aria-label="Remove color ${i + 1}">${icon('close')}</button>`;
        const [input, hex, remove] = item.children;
        const change = () => {
            if (locked || i >= settings.colors.length || input.value === settings.colors[i]) return;
            settings.colors[i] = hex.textContent = input.value;
            showSwatches();
            paletteChanged();
        };
        input.oninput = input.onchange = change;
        remove.onclick = () => {
            if (locked || settings.colors.length <= 2) return;
            settings.colors.splice(i, 1);
            showPalette();
            colorEntries[Math.min(i, settings.colors.length - 1)].input.focus();
            paletteChanged();
        };
        colorList.append(item);
        return { item, input, hex, remove };
    });

    function showValue({ key, input, value, format }) {
        value.value = format(settings[key]);
        input.setAttribute('aria-valuetext', value.value);
        fillRange(input);
    }

    function updateReset() {
        const original = presets[presetIndex];
        const changed = sliders.some(({ key }) => settings[key] !== original[key])
            || settings.colors.length !== original.colors.length
            || settings.colors.some((color, i) => color !== original.colors[i]);
        reset.setAttribute('aria-disabled', String(locked || !changed));
    }

    function updatePaletteAvailability() {
        for (const { input, remove } of colorEntries) {
            input.disabled = locked;
            remove.disabled = locked || settings.colors.length <= 2;
        }
        addColor.disabled = locked || settings.colors.length >= colorEntries.length;
    }

    function showSwatches() {
        sortedColors(settings.colors).forEach((color, i) => {
            swatches[i].style.backgroundColor = 'rgb(' + color.join(',') + ')';
        });
    }

    function showPalette() {
        showSwatches();
        colorEntries.forEach(({ item, input, hex }, i) => {
            const color = settings.colors[i];
            item.hidden = swatches[i].hidden = !color;
            if (!color) return;
            if (input.value !== color) input.value = color;
            hex.textContent = color;
        });
        updatePaletteAvailability();
    }

    function showPreset() {
        get('active-preset').textContent = settings.name;
        get('preview-heading').textContent = settings.name;
        get('print-description').textContent = settings.label;
        presetButtons.forEach((button, index) => button.setAttribute('aria-pressed', index === presetIndex));
        for (const slider of sliders) {
            if (slider.key === 'character') {
                slider.row.hidden = !settings.adjustment;
                if (slider.row.hidden) continue;
                slider.row.querySelector('label').textContent = settings.adjustment;
            }
            slider.input.value = settings[slider.key];
            showValue(slider);
        }
        showPalette();
        updateReset();
    }

    function select(i) {
        if (locked || settings === variations[i]) return;
        const previousFps = settings.fps;
        presetIndex = i;
        settings = variations[i];
        showPreset();
        onChange('preset', previousFps);
    }

    function paletteChanged() {
        updateReset();
        onChange('colors');
    }

    reset.onclick = () => {
        if (reset.getAttribute('aria-disabled') === 'true') return;
        variations[presetIndex] = copyPreset(presets[presetIndex]);
        select(presetIndex);
    };
    addColor.onclick = () => {
        const color = settings.colors.length === 2 ? '#a18a68' : '#d6a452';
        settings.colors.push(color);
        showPalette();
        colorEntries[settings.colors.length - 1].input.focus();
        paletteChanged();
    };
    showPreset();
    setupLibrary(presetButtons);

    return {
        get settings() { return settings; },
        setPalette(colors) {
            if (locked || (settings.colors.length === colors.length && colors.every((color, i) => color === settings.colors[i]))) return;
            settings.colors = colors;
            showPalette();
            paletteChanged();
        },
        setAvailability(nextLocked, ready, still) {
            const lockChanged = locked !== nextLocked;
            locked = nextLocked;
            presetButtons.forEach(button => { button.disabled = locked; });
            sliders.forEach(({ input, key }) => { input.disabled = locked || (key === 'fps' && still); });
            get('extract').disabled = locked || !ready;
            if (lockChanged) {
                updateReset();
                updatePaletteAvailability();
            }
        },
    };
}

function setupLibrary(presetButtons) {
    const library = get('presets');
    library.addEventListener('keydown', event => {
        const index = presetButtons.indexOf(event.target);
        if (index < 0) return;
        const columns = getComputedStyle(library).gridTemplateColumns.split(' ').length;
        const last = presetButtons.length - 1;
        const targets = {
            Home: 0,
            End: last,
            ArrowLeft: Math.max(0, index - 1),
            ArrowRight: Math.min(last, index + 1),
            ArrowUp: index >= columns ? index - columns : index,
            ArrowDown: index + columns <= last ? index + columns : index,
        };
        if (!Object.hasOwn(targets, event.key)) return;
        event.preventDefault();
        const button = presetButtons[targets[event.key]];
        button.focus({ preventScroll: true });
        button.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    });

    const mobile = matchMedia('(max-width: 900px) and (orientation: portrait), (max-width: 600px), (max-height: 540px) and (orientation: landscape)');
    const tabs = [get('library-tab'), get('controls-tab')];
    const scroll = tabs[0].closest('aside').querySelector('.inspector-scroll');
    const scrollPositions = new Map();
    let selected = tabs[0];
    function updatePanels() {
        for (const tab of tabs) {
            const panel = get(tab.getAttribute('aria-controls'));
            const active = tab === selected;
            tab.tabIndex = active ? 0 : -1;
            tab.setAttribute('aria-selected', String(active));
            panel.hidden = mobile.matches && !active;
            if (mobile.matches) {
                panel.setAttribute('role', 'tabpanel');
                panel.setAttribute('aria-labelledby', tab.id);
            } else {
                panel.removeAttribute('role');
                panel.setAttribute('aria-labelledby', panel.querySelector('h2').id);
            }
        }
    }
    for (const tab of tabs) {
        tab.onclick = () => {
            if (tab === selected) return;
            scrollPositions.set(selected, scroll.scrollTop);
            selected = tab;
            updatePanels();
            scroll.scrollTop = scrollPositions.get(tab) ?? 0;
        };
        tab.onkeydown = event => {
            if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[1] : tabs.find(item => item !== tab);
            next.click();
            next.focus();
        };
    }
    mobile.addEventListener('change', () => {
        updatePanels();
        if (mobile.matches) scroll.scrollTop = scrollPositions.get(selected) ?? 0;
    });
    updatePanels();
}
