import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mapDayResult, rankBySeconds } from './dailyShareRows.ts';

test('maps a Trail Words row and drops unusable ones', () => {
  const row = mapDayResult({ user_id: 'a', username: 'maya', display_name: 'Maya', avatar_path: null, guesses: null, seconds: 95, is_me: false });
  assert.deepEqual(row, { userId: 'a', username: 'maya', displayName: 'Maya', avatarPath: null, guesses: null, seconds: 95, isMe: false });
  assert.equal(mapDayResult({ user_id: 'a', username: 'maya' }), null);
  assert.equal(mapDayResult({ username: 'maya', seconds: 3 }), null);
});

test('ranks fastest first', () => {
  const rows = [
    { userId: 'a', username: 'a', displayName: 'Ben', avatarPath: null, guesses: null, seconds: 120, isMe: false },
    { userId: 'b', username: 'b', displayName: 'Ana', avatarPath: null, guesses: null, seconds: 80, isMe: true },
    { userId: 'c', username: 'c', displayName: 'Cy', avatarPath: null, guesses: 3, seconds: null, isMe: false },
  ];
  assert.deepEqual(rankBySeconds(rows).map((r) => r.displayName), ['Ana', 'Ben']);
});
