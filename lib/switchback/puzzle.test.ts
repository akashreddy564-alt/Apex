import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { lay } from './puzzle.ts';
import { buildSwitchback, segmentFits, shareSwitchback, solveSwitchback } from './puzzle.ts';

function keyFor(offset: number): string {
  const date = new Date(2026, 10, 30 + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

describe('buildSwitchback', () => {
  it('is deterministic and changes with the date', () => {
    assert.deepEqual(buildSwitchback('2026-12-01'), buildSwitchback('2026-12-01'));
    assert.notDeepEqual(buildSwitchback('2026-12-01').tray, buildSwitchback('2026-12-02').tray);
  });

  it('is solved by the public fit rule, and the decoy fits nothing', () => {
    for (let offset = 0; offset < 14; offset++) {
      const key = keyFor(offset);
      const puzzle = buildSwitchback(key);
      const solved = solveSwitchback(puzzle);
      assert.ok(solved, key);
      for (const gap of puzzle.gaps) {
        const segment = puzzle.tray.find((item) => item.id === solved![gap.id]);
        assert.ok(segment, key);
        const laid = lay(puzzle.profile[gap.from]!, segment!.deltas);
        for (let step = 0; step < segment!.deltas.length; step++) {
          assert.equal(laid[step + 1], puzzle.profile[gap.from + step + 1], key);
        }
      }
      const decoy = puzzle.tray.find((item) => item.id === 'decoy');
      assert.ok(decoy, key);
      for (const gap of puzzle.gaps) {
        assert.equal(segmentFits(gap, decoy!, puzzle.profile[gap.from]!), false, key);
      }
    }
  });

  it('shares the score without the profile', () => {
    const puzzle = buildSwitchback('2026-12-01');
    const text = shareSwitchback('2026-12-01', 4, 2);
    assert.equal(text.includes(puzzle.profile.join('-')), false);
    assert.equal(text.includes('decoy'), false);
    assert.match(text, /Switchback · Dec 1/);
  });
});
