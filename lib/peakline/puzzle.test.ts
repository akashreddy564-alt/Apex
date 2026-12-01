import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildPeakLine, feedback, isSingleSummit, sharePeakLine, solvePeakLine } from './puzzle.ts';

function keyFor(offset: number): string {
  const date = new Date(2026, 10, 30 + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

describe('buildPeakLine', () => {
  it('is deterministic and changes with the date', () => {
    assert.deepEqual(buildPeakLine('2026-12-01'), buildPeakLine('2026-12-01'));
    assert.notDeepEqual(buildPeakLine('2026-12-01').line, buildPeakLine('2026-12-02').line);
  });

  it('hides a single summit the readings can recover', () => {
    for (let offset = 0; offset < 14; offset++) {
      const key = keyFor(offset);
      const puzzle = buildPeakLine(key);
      assert.equal(isSingleSummit(puzzle.line), true, key);
      assert.deepEqual(feedback(puzzle.line, puzzle.line), ['on', 'on', 'on', 'on', 'on', 'on']);
      const reads = solvePeakLine(puzzle.line);
      assert.ok(reads > 0 && reads <= 5, `${key} took ${reads}`);
    }
  });

  it('shares the read count without the elevations', () => {
    const puzzle = buildPeakLine('2026-12-01');
    const text = sharePeakLine('2026-12-01', 4, 7);
    assert.equal(text.includes(puzzle.line.join(',')), false);
    assert.equal(text, ['Peak Line #335', '⛰️⛰️⛰️⛰️', '🔥 7-day streak'].join('\n'));
  });
});
