import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { applyFinish, emptyRecord, parseRecord, visibleStreak } from './record.ts';

describe('applyFinish', () => {
  it('extends a streak and keeps the better score', () => {
    let record = applyFinish(emptyRecord(), '2026-12-01', 5, 'low');
    record = applyFinish(record, '2026-12-02', 4, 'low');
    assert.equal(record.currentStreak, 2);
    record = applyFinish(record, '2026-12-02', 6, 'low');
    assert.equal(record.days['2026-12-02'], 4);
    record = applyFinish(record, '2026-12-02', 3, 'low');
    assert.equal(record.days['2026-12-02'], 3);
    assert.equal(record.solved, 2);
  });

  it('resets after a gap', () => {
    let record = applyFinish(emptyRecord(), '2026-12-01', 10, 'high');
    record = applyFinish(record, '2026-12-03', 12, 'high');
    assert.equal(record.currentStreak, 1);
    assert.equal(record.maxStreak, 1);
    assert.equal(visibleStreak(record, '2026-12-03'), 1);
    assert.equal(visibleStreak(record, '2026-12-04'), 1);
    assert.equal(visibleStreak(record, '2026-12-05'), 0);
  });

  it('drops a broken record back to empty', () => {
    const record = parseRecord({ lastSolved: 'nope', days: { '2026-12-01': 4, bad: 1 }, currentStreak: 2 });
    assert.equal(record.lastSolved, null);
    assert.deepEqual(record.days, { '2026-12-01': 4 });
    assert.deepEqual(parseRecord(null), emptyRecord());
  });
});

describe('a normal daily streak', () => {
  it('counts consecutive days, breaks on a miss, and keeps the best run', () => {
    let r = emptyRecord();
    r = applyFinish(r, '2026-12-01', 60, 'low');
    r = applyFinish(r, '2026-12-02', 50, 'low');
    r = applyFinish(r, '2026-12-03', 40, 'low');
    assert.equal(visibleStreak(r, '2026-12-03'), 3);
    // Not played yet today: yesterday's streak still shows, ready to extend.
    assert.equal(visibleStreak(r, '2026-12-04'), 3);
    // A whole day missed: back to 0 until the next solve.
    assert.equal(visibleStreak(r, '2026-12-05'), 0);
    r = applyFinish(r, '2026-12-05', 30, 'low');
    assert.equal(visibleStreak(r, '2026-12-05'), 1);
    assert.equal(r.maxStreak, 3);
  });

  it('counts a day once: replaying today or an old grid never moves it', () => {
    let r = applyFinish(emptyRecord(), '2026-12-01', 60, 'low');
    r = applyFinish(r, '2026-12-02', 50, 'low');
    r = applyFinish(r, '2026-12-02', 20, 'low');
    assert.equal(r.currentStreak, 2);
    assert.equal(r.days['2026-12-02'], 20);
    r = applyFinish(r, '2026-11-20', 10, 'low');
    assert.equal(r.currentStreak, 2);
    assert.equal(r.lastSolved, '2026-12-02');
  });

  it('runs across a month end', () => {
    let r = applyFinish(emptyRecord(), '2026-11-30', 60, 'low');
    r = applyFinish(r, '2026-12-01', 60, 'low');
    assert.equal(visibleStreak(r, '2026-12-01'), 2);
  });
});
