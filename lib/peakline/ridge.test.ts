import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { rangePath, sceneMetrics, summitPath, uniquePeak } from './ridge.ts';

describe('sceneMetrics', () => {
  it('stands taller bars higher on one integer grid', () => {
    const scene = sceneMetrics([2, 6, 12, 9, 5, 3], 360, 240, 12);
    assert.equal(scene.frames.length, 6);
    assert.ok(scene.frames[2]!.tip < scene.frames[1]!.tip);
    assert.ok(scene.frames[2]!.rock > scene.frames[5]!.rock);
    const width = scene.frames[0]!.width;
    assert.equal(width % 2, 0);
    const gaps = new Set<number>();
    for (const frame of scene.frames) {
      assert.equal(frame.width, width);
      assert.equal(frame.x, Math.round(frame.x));
      assert.equal(frame.tip, Math.round(frame.tip));
      assert.equal(frame.base, scene.base);
      assert.ok(frame.x >= 0);
      assert.ok(frame.x + frame.width <= 360);
      const next = scene.frames[frame.index + 1];
      if (next) gaps.add(next.x - (frame.x + frame.width));
    }
    assert.equal(gaps.size, 1);
    assert.equal(uniquePeak([2, 6, 12, 9, 5, 3]), 2);
    assert.equal(uniquePeak([6, 6, 6, 6, 6, 6]), null);
    const fill = summitPath(scene.frames);
    assert.equal(fill.endsWith('Z'), true);
    assert.equal(fill.includes('.'), false);
    assert.equal(rangePath(360, 240).includes('Q'), false);
    assert.equal(rangePath(360, 240).endsWith('Z'), true);
  });
});
