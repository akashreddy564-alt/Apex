import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildPace, sharePace, solvePace, walk } from './puzzle.ts';

function keyFor(offset: number): string {
  const date = new Date(2026, 10, 30 + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

describe('buildPace', () => {
  it('is deterministic and changes with the date', () => {
    assert.deepEqual(buildPace('2026-12-01'), buildPace('2026-12-01'));
    assert.notDeepEqual(buildPace('2026-12-01').legs, buildPace('2026-12-02').legs);
  });

  it('has a solvable plan, and pushing straight through fails', () => {
    for (let offset = 0; offset < 14; offset++) {
      const key = keyFor(offset);
      const puzzle = buildPace(key);
      const plan = solvePace(puzzle);
      assert.ok(plan, key);
      assert.ok(plan!.light > 0, key);
      assert.equal(walk(puzzle.legs, plan!.take).light, plan!.light, key);
      assert.equal(walk(puzzle.legs, puzzle.legs.map(() => false)).ok, false, key);
      assert.equal(plan!.take.some(Boolean), true, key);
      // No successful plan keeps more light than the solver's answer.
      const n = puzzle.legs.length;
      let best = 0;
      for (let mask = 0; mask < 1 << n; mask++) {
        const take = puzzle.legs.map((leg, index) => Boolean(leg.offer) && (mask & (1 << index)) !== 0);
        const result = walk(puzzle.legs, take);
        if (result.ok) best = Math.max(best, result.light);
      }
      assert.equal(best, plan!.light, key);
    }
  });

  it('shares the daylight without the stop list', () => {
    const puzzle = buildPace('2026-12-01');
    const text = sharePace('2026-12-01', 90, 3);
    for (const leg of puzzle.legs) assert.equal(text.includes(leg.name), false);
    assert.match(text, /Pace · Dec 1/);
    assert.match(text, /90 min of light/);
  });
});
