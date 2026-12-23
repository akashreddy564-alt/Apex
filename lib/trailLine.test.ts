import assert from 'node:assert/strict';
import { it } from 'node:test';

import { bearing, compassWord, nearestOnLine, pointAlong, trailLine } from './trailLine.ts';

it('measures a line and finds places on it', () => {
  const line = trailLine([[-118, 36], [-118, 36.01, 900], [-118, 36.02]])!;
  assert.ok(Math.abs(line.lengthM - 2224) < 2);
  assert.deepEqual(pointAlong(line, -5), [-118, 36]);
  assert.deepEqual(pointAlong(line, 1e9), [-118, 36.02]);
  assert.ok(Math.abs(pointAlong(line, 1112)[1] - 36.01) < 1e-5);
  const hit = nearestOnLine(line, [-117.999, 36.005]);
  assert.ok(Math.abs(hit.alongM - 556) < 2 && Math.abs(hit.offM - 90) < 1);
});

it('refuses a line with nothing to measure', () => {
  assert.equal(trailLine([[-118, 36]]), null);
  assert.equal(trailLine([[-118, 36], [-118, 36]]), null);
  assert.equal(trailLine(null), null);
});

it('names the way back', () => {
  assert.equal(compassWord(bearing([-118, 36], [-118, 37])), 'north');
  assert.equal(compassWord(bearing([-118, 36], [-118.01, 36.008])), 'northwest');
  assert.equal(compassWord(359), 'north');
});
