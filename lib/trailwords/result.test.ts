import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mulberry32 } from '../daily/random.ts';
import { CONFETTI_COUNT, CONFETTI_SECONDS, confettiAt, confettiPieces } from './confetti.ts';
import { parseAverage, resultLine, timeBars } from './result.ts';

test('no average until the server has one', () => {
  assert.equal(parseAverage(null), null);
  assert.equal(parseAverage(undefined), null);
  assert.equal(parseAverage(0), null);
  assert.equal(parseAverage('140'), null);
  assert.equal(parseAverage(140.4), 140);
});

test('the line cheers a faster time and never scolds a slower one', () => {
  assert.equal(resultLine(102, 140, 8), '38 seconds faster than today’s average');
  assert.equal(resultLine(139, 140, 8), '1 second faster than today’s average');
  assert.equal(resultLine(60, 132, 8), '1:12 faster than today’s average');
  assert.equal(resultLine(140, 140, 8), 'Right on today’s average');
  assert.equal(resultLine(200, 140, 8), 'All 8 words found');
  assert.equal(resultLine(102, null, 8), 'All 8 words found');
});

test('the longer time fills its bar', () => {
  assert.deepEqual(timeBars(70, 140), { you: 0.5, average: 1 });
  assert.deepEqual(timeBars(140, 70), { you: 1, average: 0.5 });
});

test('confetti goes up from the bottom, comes back down, and is gone at the end', () => {
  const pieces = confettiPieces(mulberry32(7));
  assert.equal(pieces.length, CONFETTI_COUNT);
  for (const piece of pieces) {
    assert.equal(confettiAt(piece, 0).opacity, 0);
    const high = confettiAt(piece, 0.9);
    assert.ok(high.y > 0.35, `reaches ${high.y}`);
    const end = confettiAt(piece, CONFETTI_SECONDS);
    assert.ok(end.y < high.y);
    assert.equal(end.opacity, 0);
  }
});
