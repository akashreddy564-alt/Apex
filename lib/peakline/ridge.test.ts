import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mistPath, sceneMetrics, summitPath, uniquePeak } from './ridge.ts';

describe('sceneMetrics', () => {
  it('stands taller bars higher and keeps every column inside the scene', () => {
    const scene = sceneMetrics([2, 6, 12, 9, 5, 3], 360, 240, 12);
    assert.equal(scene.frames.length, 6);
    assert.ok(scene.frames[2]!.tip < scene.frames[1]!.tip);
    assert.ok(scene.frames[2]!.rock > scene.frames[5]!.rock);
    for (const frame of scene.frames) {
      assert.ok(frame.x >= 0);
      assert.ok(frame.x + frame.width <= 360);
      assert.ok(frame.tip < frame.base);
    }
    assert.equal(uniquePeak([2, 6, 12, 9, 5, 3]), 2);
    assert.equal(uniquePeak([6, 6, 6, 6, 6, 6]), null);
    const fill = summitPath(scene.frames);
    assert.equal(fill.endsWith('Z'), true);
    assert.equal(mistPath(360, 240, 18).endsWith('Z'), true);
  });
});
