import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { actorNames, groupNotifications, sectionNotifications, weekTally } from './notificationGroups.ts';
import type { AppNotification } from './safetyRules.ts';

let seq = 0;
const n = (over: Partial<AppNotification>): AppNotification => ({
  id: `n${++seq}`,
  kind: 'like',
  actorId: `a${seq}`,
  actorName: `Person ${seq}`,
  actorUsername: `p${seq}`,
  postId: null,
  trailName: null,
  groupId: null,
  groupName: null,
  commentBody: null,
  createdAt: '2026-12-11T10:00:00Z',
  read: false,
  ...over,
});
const now = new Date('2026-12-11T12:00:00Z');

describe('groupNotifications', () => {
  it('folds likes on one hike into one row, newest first, one per person', () => {
    const groups = groupNotifications([
      n({ postId: 'p1', actorName: 'Maya', actorId: 'm', createdAt: '2026-12-11T09:00:00Z' }),
      n({ postId: 'p1', actorName: 'Jordan', actorId: 'j', createdAt: '2026-12-11T11:00:00Z' }),
      n({ postId: 'p1', actorName: 'Maya', actorId: 'm', createdAt: '2026-12-11T08:00:00Z' }),
      n({ postId: 'p2', actorName: 'Sam', actorId: 's' }),
    ]);
    assert.equal(groups.length, 2);
    assert.deepEqual(groups[0]!.items.map((i) => i.actorName), ['Jordan', 'Maya']);
  });

  it('keeps comments one per row', () => {
    const groups = groupNotifications([n({ kind: 'comment', postId: 'p1' }), n({ kind: 'comment', postId: 'p1' })]);
    assert.equal(groups.length, 2);
  });

  it('a group is unread while any of it is', () => {
    const [group] = groupNotifications([n({ kind: 'follow', read: false }), n({ kind: 'follow', read: false })]);
    assert.equal(group!.read, false);
    assert.equal(group!.items.length, 2);
  });
});

describe('sectionNotifications', () => {
  it('splits New, This week and Earlier', () => {
    const sections = sectionNotifications(
      [
        n({ kind: 'comment', read: false }),
        n({ kind: 'comment', read: true, createdAt: '2026-12-09T10:00:00Z' }),
        n({ kind: 'comment', read: true, createdAt: '2026-11-01T10:00:00Z' }),
      ],
      now,
    );
    assert.deepEqual(sections.map((s) => s.title), ['New', 'This week', 'Earlier']);
  });
});

describe('weekTally and actorNames', () => {
  it('counts the last 7 days only', () => {
    const tally = weekTally(
      [n({ kind: 'like' }), n({ kind: 'like' }), n({ kind: 'follow' }), n({ kind: 'like', createdAt: '2026-11-01T00:00:00Z' })],
      now,
    );
    assert.deepEqual(tally, { likes: 2, comments: 0, followers: 1 });
  });

  it('names one, two, or two and the rest', () => {
    const [group] = groupNotifications(['A', 'B', 'C', 'D'].map((name) => n({ postId: 'x', actorName: name, actorId: name })));
    assert.equal(actorNames(group!), 'A, B and 2 others');
  });
});

describe('follow folding', () => {
  it('keeps "followed you back" apart from new followers', () => {
    const groups = groupNotifications([n({ kind: 'follow' }), n({ kind: 'friend_accepted' }), n({ kind: 'friend_request' })]);
    assert.equal(groups.length, 2);
  });
});
