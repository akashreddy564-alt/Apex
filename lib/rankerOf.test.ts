import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MOCK_USER_ID } from '../data/mockTrails.ts';
import { describePlacement, withStoredScores } from './ranking.ts';

const row = (trail_id: string, position: string, user_id: string) => ({
  id: `r-${trail_id}`, user_id, trail_id, hike_type: 'hike', bucket: 'loved' as const, position, comparison_count: 0, updated_at: '',
});

test('a hike ranked just now is scored among the ones already synced', () => {
  const rows = withStoredScores([row('a', 'a0', 'account'), row('b', 'a1', 'account'), row('new', 'a0V', MOCK_USER_ID)]);
  assert.deepEqual(rows.map((r) => r.score), [9.5, 7.5, 8.5]);
  const placed = describePlacement(rows, 'new');
  assert.equal(placed?.count, 3);
  assert.equal(placed?.ordinal, 2);
});

test('two accounts on one phone stay apart', () => {
  const rows = withStoredScores([row('a', 'a0', 'one'), row('b', 'a1', 'two'), row('new', 'a2', MOCK_USER_ID)]);
  assert.equal(describePlacement(rows, 'new')?.count, 1);
});
