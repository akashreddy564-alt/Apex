import assert from 'node:assert/strict';
import { test } from 'node:test';

import { feedStart, FOLLOW_TARGET, suggestAfter } from './feedStart.ts';

test('your own hikes come first, then people, then patience', () => {
  assert.equal(feedStart({ ranked: 0, following: 0 }), 'rank');
  assert.equal(feedStart({ ranked: 0, following: 4 }), 'rank');
  assert.equal(feedStart({ ranked: 3, following: 0 }), 'follow');
  assert.equal(feedStart({ ranked: 3, following: 2 }), 'quiet');
});

test('suggestions sit between posts until you follow enough people', () => {
  assert.equal(suggestAfter({ posts: 0, following: 0 }), -1);
  assert.equal(suggestAfter({ posts: 6, following: 1 }), 0);
  assert.equal(suggestAfter({ posts: 6, following: FOLLOW_TARGET }), -1);
});
