import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gamePostLine, mapGamePost, mergeFeed, type GamePost } from './gamePostRules.ts';

const row = {
  owner_id: 'u1',
  username: 'srich',
  display_name: 'Sricharan K',
  avatar_path: null,
  game: 'trailwords',
  puzzle_date: '2026-12-06',
  seconds: 134,
  shared_at: '2026-12-06T18:00:00Z',
  likes: 2,
  liked: true,
  comments: 1,
  is_mine: false,
};

function game(at: string, id = at): GamePost {
  return { ...(mapGamePost(row) as GamePost), id, sharedAt: at };
}

describe('game posts', () => {
  it('maps a server row with a stable id', () => {
    const post = mapGamePost(row);
    assert.equal(post?.id, 'game:u1:trailwords:2026-12-06');
    assert.equal(post?.displayName, 'Sricharan K');
    assert.equal(post?.likeCount, 2);
    assert.equal(post?.liked, true);
  });

  it('drops rows missing who or when', () => {
    assert.equal(mapGamePost({ ...row, owner_id: null }), null);
    assert.equal(mapGamePost({ ...row, shared_at: undefined }), null);
  });

  it('reads as personal', () => {
    const post = mapGamePost(row) as GamePost;
    assert.deepEqual(gamePostLine(post, 214), { who: 'Sricharan K', rest: ' played Switchback #214' });
    assert.equal(gamePostLine({ ...post, isMine: true }, 214).who, 'You');
  });

  it('merges by time, newest first', () => {
    const hikes = [{ id: 'h1', postedAt: '2026-12-06T20:00:00Z' }, { id: 'h2', postedAt: '2026-12-05T10:00:00Z' }];
    const items = mergeFeed(hikes, [game('2026-12-06T12:00:00Z')], false);
    assert.deepEqual(items.map((i) => i.kind), ['hike', 'game', 'hike']);
  });

  it('holds back game posts older than the loaded hikes while more pages remain', () => {
    const hikes = [{ id: 'h1', postedAt: '2026-12-06T20:00:00Z' }];
    const old = game('2026-12-01T12:00:00Z');
    assert.equal(mergeFeed(hikes, [old], true).length, 1);
    assert.equal(mergeFeed(hikes, [old], false).length, 2);
  });

  it('shows game posts on their own when there are no hikes', () => {
    assert.equal(mergeFeed([], [game('2026-12-01T12:00:00Z')], true).length, 1);
  });
});
