import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { controls, extractPalette, patterns, presets, proofSize, sortedColors, technique } from './presets.js';

test('ordered matrices use each threshold rank exactly once', () => {
    for (const { size, ranks } of patterns) {
        const expected = Array.from({ length: size ** 2 }, (_, rank) => rank);
        assert.deepEqual([...ranks].sort((a, b) => a - b), expected);
    }
});

test('three-ink extraction keeps a middle value between black and paper', () => {
    const pixels = Uint8ClampedArray.from([0, 64, 192, 255].flatMap(tone => [tone, tone, tone, 255]));
    assert.deepEqual(extractPalette(pixels, 3), ['#000000', '#404040', '#ffffff']);
});

test('each print owns a distinct proof row, valid controls and a complete palette', async () => {
    const sheet = sharp(fileURLToPath(new URL('./proofs.webp', import.meta.url)));
    const { width, height } = await sheet.metadata();
    assert.equal(width, proofSize.width);
    assert.equal(height % proofSize.height, 0);
    assert.equal(new Set(presets.map(p => p.process)).size, presets.length);
    assert.deepEqual(new Set(presets.map(p => p.process)), new Set(Object.values(technique)));
    const rows = new Set();
    for (const preset of presets) {
        assert.ok(patterns[preset.pattern]);
        assert.ok(preset.colors.length >= 2 && preset.colors.length <= 4);
        assert.ok(preset.colors.every(hex => /^#[a-f0-9]{6}$/.test(hex)));
        for (const { key, min, max } of controls) {
            if (key === 'character' && !preset.adjustment) continue;
            assert.ok(preset[key] >= min && preset[key] <= max);
        }
        const top = preset.process * proofSize.height;
        const data = await sheet.clone().extract({ top, left: 0, ...proofSize }).raw().toBuffer();
        assert.ok(data.some(byte => byte !== data[0]));
        rows.add(data.toString('base64'));
    }
    assert.equal(rows.size, presets.length);
});

test('ink roles follow encoded luma independent of editor order', () => {
    const colors = ['#ffffff', '#ff0000', '#00ff00', '#0000ff'];
    assert.deepEqual(sortedColors(colors), [[0, 0, 255], [255, 0, 0], [0, 255, 0], [255, 255, 255]]);
    assert.equal(colors[0], '#ffffff');
});
