import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { sceneMetrics } from './ridge.ts';
import { SUMMIT_SAMPLES, apexPoint, columnProfile, mixProfiles, mountainProfile, profilePath } from './summit.ts';

describe('mountainProfile', () => {
  const scene = sceneMetrics([2, 5, 8, 12, 7, 3], 360, 252, 12);
  const start = columnProfile(scene.frames, scene.width);
  const end = mountainProfile(scene.frames, scene.width);
  const base = scene.base;
  const peak = Math.min(...scene.frames.map((frame) => frame.tip));

  it('samples both outlines the same way and passes through every bar top', () => {
    assert.ok(start.length >= SUMMIT_SAMPLES);
    assert.equal(end.length, start.length);
    for (const frame of scene.frames) {
      const center = frame.x + frame.width / 2;
      const onBar = end.find((point) => Math.abs(point.x - center) < 0.05);
      assert.ok(onBar, `missing vertex for bar ${frame.index}`);
      assert.ok(Math.abs(onBar.y - frame.tip) < 0.05, `bar ${frame.index} tip ${frame.tip} curve ${onBar.y}`);
    }
    const verbs = (path: string) => path.match(/[MLZ]/g)?.length;
    assert.equal(verbs(profilePath(start, base)), verbs(profilePath(end, base)));
  });

  it('stays between the baseline and the apex, and the mix is the morph', () => {
    for (const point of end) {
      assert.ok(point.y <= base + 0.01, `below baseline ${point.y}`);
      assert.ok(point.y >= peak - 0.01, `above apex ${point.y}`);
    }
    const mid = mixProfiles(start, end, 0.5);
    assert.equal(mid[0]!.y, (start[0]!.y + end[0]!.y) / 2);
    assert.equal(mixProfiles(start, end, 0)[10]!.y, start[10]!.y);
    assert.equal(mixProfiles(start, end, 1)[10]!.y, end[10]!.y);
    const apex = apexPoint(scene.frames);
    assert.equal(apex!.y, peak);
    assert.equal(apex!.x, scene.frames[3]!.x + scene.frames[3]!.width / 2);
  });
});
