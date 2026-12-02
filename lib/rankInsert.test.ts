import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answer, expectedComparisons, startSession, undo } from './ranking.ts';
import { insertBatch, insertInto, remainingComparisons } from './rankInsert.ts';

test('binary insert hits every index within the log bound, including an empty list', () => {
  for (let length = 0; length <= 32; length++) {
    const order = Array.from({ length }, (_, index) => `t${index}`);
    for (let index = 0; index <= length; index++) {
      const result = insertInto(order, 'new', index);
      assert.equal(result.ok, true);
      if (!result.ok) continue;
      assert.equal(result.index, index);
      assert.equal(result.order[index], 'new');
      assert.deepEqual(
        result.order.filter((id) => id !== 'new'),
        order,
      );
      assert.ok(result.comparisons <= expectedComparisons(length));
      assert.equal(result.comparisons, result.choices.length);
    }
  }
  const first = insertInto([], 'only', 0);
  assert.equal(first.ok && first.comparisons, 0);
  assert.deepEqual(first.ok && first.order, ['only']);
});

test('a batch keeps earlier hikes in order and refuses a duplicate', () => {
  const batch = insertBatch(
    ['a', 'b', 'c'],
    [
      { id: 'x', index: 1 },
      { id: 'x', index: 0 },
      { id: '', index: 0 },
      { id: 'y', index: 0 },
      { id: 'z', index: 99 },
    ],
  );
  assert.deepEqual(batch.order, ['y', 'a', 'x', 'b', 'c']);
  assert.deepEqual(
    batch.placed.map((row) => row.id),
    ['x', 'y'],
  );
  assert.deepEqual(
    batch.rejected.map((row) => row.reason),
    ['duplicate', 'empty', 'out-of-range'],
  );
  const comparisons = batch.placed.reduce((sum, row) => sum + row.comparisons, 0);
  assert.ok(comparisons <= expectedComparisons(3) + expectedComparisons(4));
});

test('undo walks a finished insert back to the original window', () => {
  const order = ['a', 'b', 'c', 'd', 'e'];
  const placed = insertInto(order, 'new', 2);
  assert.equal(placed.ok, true);
  if (!placed.ok) return;
  let session = startSession(order);
  for (const choice of placed.choices) {
    session = answer(session, choice);
  }
  assert.equal(session.done, 2);
  while (session.history.length > 0) session = undo(session);
  assert.equal(session.done, null);
  assert.equal(session.low, 0);
  assert.equal(session.high, order.length - 1);
  assert.deepEqual(session.skipped, []);
});

test('skip always finishes and the remaining count drops as opponents are passed', () => {
  const order = ['a', 'b', 'c', 'd'];
  let session = startSession(order);
  assert.equal(remainingComparisons(session), expectedComparisons(order.length));
  const started = remainingComparisons(session);
  session = answer(session, 'skip');
  assert.equal(session.done, null);
  assert.ok(remainingComparisons(session) <= started);
  let guard = order.length + 1;
  while (session.done == null && guard > 0) {
    session = answer(session, 'skip');
    guard -= 1;
  }
  assert.notEqual(session.done, null);
  assert.equal(remainingComparisons(session), 0);
  assert.ok(session.history.length <= order.length);
});

test('the first hike in a bucket has nothing left to compare', () => {
  assert.equal(remainingComparisons(startSession([])), 0);
});

test('one answer shrinks the window', () => {
  let session = startSession(['a', 'b', 'c', 'd']);
  const before = remainingComparisons(session);
  session = answer(session, 'opponent');
  assert.ok(remainingComparisons(session) < before);
  assert.equal(session.done, null);
});
