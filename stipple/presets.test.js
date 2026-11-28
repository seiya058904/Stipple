import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractPalette, patterns } from './presets.js';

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
