import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { applySolve, emptyRidge, formatRidgeTime, paceBand, parseRidge, shareText, visibleStreak, weekMarks } from './stats.ts';

describe('applySolve', () => {
  it('starts a streak, extends it, and ignores a worse replay', () => {
    let record = applySolve(emptyRidge(), '2026-12-01', 42);
    assert.equal(record.currentStreak, 1);
    assert.equal(record.solved, 1);
    assert.equal(record.days['2026-12-01'], 42);
    record = applySolve(record, '2026-12-02', 30);
    assert.equal(record.currentStreak, 2);
    assert.equal(record.maxStreak, 2);
    record = applySolve(record, '2026-12-02', 48);
    assert.equal(record.days['2026-12-02'], 30);
    assert.equal(record.solved, 2);
    assert.equal(record.currentStreak, 2);
    record = applySolve(record, '2026-12-02', 18);
    assert.equal(record.days['2026-12-02'], 18);
    assert.equal(record.currentStreak, 2);
  });

  it('resets after a gap and does not let an older day move the streak backward', () => {
    let record = applySolve(emptyRidge(), '2026-12-01', 20);
    record = applySolve(record, '2026-12-04', 20);
    assert.equal(record.currentStreak, 1);
    assert.equal(record.maxStreak, 1);
    record = applySolve(record, '2026-12-03', 15);
    assert.equal(record.lastSolved, '2026-12-04');
    assert.equal(record.currentStreak, 1);
    assert.equal(record.days['2026-12-03'], 15);
    assert.equal(record.solved, 3);
  });

  it('drops a draft for the day that was just solved', () => {
    const start = { ...emptyRidge(), draft: { date: '2026-12-01', path: [{ r: 0, c: 0 }], elapsedMs: 1000 } };
    const record = applySolve(start, '2026-12-01', 12);
    assert.equal(record.draft, null);
  });

  it('rejects a bad date', () => {
    const record = applySolve(emptyRidge(), '2026-02-31', 10);
    assert.equal(record.solved, 0);
  });
});

describe('visibleStreak', () => {
  it('holds through the next morning and breaks the morning after that', () => {
    const record = applySolve(emptyRidge(), '2026-12-01', 10);
    assert.equal(visibleStreak(record, '2026-12-01'), 1);
    assert.equal(visibleStreak(record, '2026-12-02'), 1);
    assert.equal(visibleStreak(record, '2026-12-03'), 0);
  });
});

describe('shareText', () => {
  it('grades the pace and never prints a cell', () => {
    assert.equal(paceBand(20, 40), 5);
    assert.equal(paceBand(40, 40), 4);
    assert.equal(paceBand(50, 40), 3);
    assert.equal(paceBand(70, 40), 2);
    assert.equal(paceBand(80, 40), 1);
    const text = shareText({
      date: '2026-12-01',
      number: 335,
      rows: 5,
      cols: 5,
      seconds: 38,
      parSeconds: 40,
      streak: 6,
    });
    assert.equal(text, ['Ridge #335', 'Tue Dec 1 · 5×5', '0:38 · Under par', '🟩🟩🟩🟩⬜', 'Streak 6'].join('\n'));
    assert.equal(text.includes('0,0'), false);
    assert.equal(text.includes('cairn'), false);
    assert.equal(formatRidgeTime(38), '0:38');
    assert.equal(formatRidgeTime(3661), '1:01:01');
  });
});

describe('parseRidge', () => {
  it('drops broken fields and keeps a valid day', () => {
    const record = parseRidge({
      currentStreak: 4,
      maxStreak: 2,
      lastSolved: 'nope',
      solved: 3,
      days: { '2026-12-01': 12, '2026-13-01': 4, bad: 1 },
      draft: { date: '2026-12-01', path: [{ r: 1, c: 2 }, { r: -1, c: 0 }], elapsedMs: 500 },
    });
    assert.equal(record.lastSolved, null);
    assert.deepEqual(record.days, { '2026-12-01': 12 });
    assert.equal(record.maxStreak, 4);
    assert.equal(record.draft, null);
    assert.deepEqual(parseRidge(null), emptyRidge());
  });
});

describe('weekMarks', () => {
  it('marks the Monday-first week, including a Sunday', () => {
    const marks = weekMarks({ '2026-11-30': 10, '2026-12-01': 12 }, '2026-12-01');
    assert.deepEqual(
      marks.map((mark) => mark.solved),
      [true, true, false, false, false, false, false],
    );
    assert.equal(marks[1]!.today, true);
    assert.equal(marks[1]!.label, 'T');
  });
});
