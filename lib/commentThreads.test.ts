import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { threadComments, threadRoot, withCommentLike, withoutThread } from './commentThreads.ts';

const list = [
  { id: 'a' },
  { id: 'b', parentId: null },
  { id: 'a1', parentId: 'a' },
  { id: 'x1', parentId: 'hidden' },
  { id: 'a2', parentId: 'a' },
];

describe('comment threads', () => {
  it('puts replies under their comment and hides replies to a hidden one', () => {
    assert.deepEqual(
      threadComments(list).map((t) => [t.comment.id, t.replies.map((r) => r.id)]),
      [['a', ['a1', 'a2']], ['b', []]],
    );
  });
  it('keeps a reply to a reply in the same thread', () => {
    assert.equal(threadRoot({ id: 'a1', parentId: 'a' }), 'a');
    assert.equal(threadRoot({ id: 'a' }), 'a');
  });
  it('deletes a comment with its replies, or one reply alone', () => {
    assert.deepEqual(withoutThread(list, 'a').map((c) => c.id), ['b', 'x1']);
    assert.deepEqual(withoutThread(list, 'a1').map((c) => c.id), ['a', 'b', 'x1', 'a2']);
  });
  it('likes once and never counts below zero', () => {
    const one = withCommentLike<{ id: string; liked?: boolean; likeCount?: number }>([{ id: 'a' }], 'a', true);
    assert.deepEqual(one, [{ id: 'a', liked: true, likeCount: 1 }]);
    assert.deepEqual(withCommentLike(one, 'a', true), one);
    assert.equal(withCommentLike([{ id: 'a', liked: true, likeCount: 0 }], 'a', false)[0]!.likeCount, 0);
  });
});
