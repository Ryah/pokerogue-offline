import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitGame } from '../new-files/src/system/offline/touch-layout.ts';

for (const [width, height] of [[320, 640], [884, 1104], [1104, 884], [1920, 1080], [2208, 1840]]) {
  test(`fit ${width}x${height} without distortion, clipping or control overlap`, () => {
    const box = fitGame(width, height, 56);
    assert.ok(box.width <= width);
    assert.ok(box.height <= height - 56);
    assert.ok(Math.abs(box.width / box.height - 16 / 9) < 0.00001);
    assert.ok(box.left >= 0 && box.top >= 0);
    assert.ok(box.top + box.height <= height - 56);
  });
}
