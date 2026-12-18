import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyRecord, type GameRecord } from './record.ts';
import { streakWarning } from './streakWarning.ts';

const rec = (lastSolved: string | null, currentStreak: number): GameRecord => ({ ...emptyRecord(), lastSolved, currentStreak });
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

describe('streakWarning', () => {
  it('warns at 9 pm on the day that has to be played', () => {
    const w = streakWarning(rec('2026-12-10', 5), at(2026, 12, 11, 14));
    assert.ok(w);
    assert.equal(w.streak, 5);
    assert.deepEqual(w.at, at(2026, 12, 11, 21));
  });

  it('solved today: warns at 9 pm tomorrow', () => {
    const w = streakWarning(rec('2026-12-11', 3), at(2026, 12, 11, 8));
    assert.deepEqual(w?.at, at(2026, 12, 12, 21));
  });

  it('crosses months and years', () => {
    assert.deepEqual(streakWarning(rec('2026-12-31', 4), at(2026, 12, 31, 23))?.at, at(2027, 1, 1, 21));
  });

  it('no warning once 9 pm has passed, for short streaks, or a broken streak', () => {
    assert.equal(streakWarning(rec('2026-12-10', 5), at(2026, 12, 11, 21, 30)), null);
    assert.equal(streakWarning(rec('2026-12-10', 1), at(2026, 12, 11, 9)), null);
    assert.equal(streakWarning(rec('2026-12-08', 9), at(2026, 12, 11, 9)), null);
    assert.equal(streakWarning(rec(null, 0), at(2026, 12, 11, 9)), null);
  });
});
