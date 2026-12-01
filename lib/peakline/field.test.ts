import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { formatStanding, mockField, parsePeakField, summarize, topShare, withPlayer } from './field.ts';

describe('peak field', () => {
  it('puts a unique best score in the top 1 percent of a hundred', () => {
    const buckets = [1, 0, 0, 0, 99, 0, 0, 0];
    assert.equal(topShare(buckets, 1), 1);
    assert.equal(topShare(buckets, 5), 100);
  });

  it('builds the same mock crowd for a date and folds you in once', () => {
    const first = mockField('2026-12-01');
    const again = mockField('2026-12-01');
    assert.deepEqual(first, again);
    assert.notEqual(mockField('2026-12-02').players, 0);
    assert.equal(first.yours, null);
    const withYou = withPlayer(first, 4);
    assert.equal(withYou.players, first.players + 1);
    assert.equal(withYou.yours, 4);
    assert.equal(withYou.buckets[3], first.buckets[3]! + 1);
    assert.equal(withPlayer(withYou, 4), withYou);
    const text = formatStanding(withYou);
    assert.match(text, /^You: 4 · Avg: \d+\.\d · Top \d+%$/);
  });

  it('reads an aggregate payload back into the same summary', () => {
    const field = summarize([0, 2, 4, 10, 8, 3, 1, 0], 4);
    const parsed = parsePeakField({ buckets: field.buckets, yours: 4 });
    assert.deepEqual(parsed, field);
    assert.equal(parsed!.avg, field.avg);
    assert.ok(parsed!.topPercent != null && parsed!.topPercent < 100);
  });
});
