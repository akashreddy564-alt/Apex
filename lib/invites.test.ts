import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  archiveDays,
  canClaimInviter,
  effectiveStyle,
  flyoverAccess,
  inviteBarState,
  inviteFromUrl,
  inviteUrl,
  isArchiveDay,
  isUnlocked,
  nextReward,
  parseClaimResult,
  parseInviteProgress,
  progressLine,
  styleUnlocked,
  unlockHint,
  usablePendingInviter,
} from './invites.ts';

const ID = '3f1b6c1e-8d2a-4b9e-9f00-0a1b2c3d4e5f';

const TOKEN = '0123456789abcdef01234567';

describe('inviteUrl', () => {
  it('points at the site page by id, with the token when there is one', () => {
    assert.equal(inviteUrl(ID), `https://hikeapex.com/i/${ID}`);
    assert.equal(inviteUrl(ID, TOKEN), `https://hikeapex.com/i/${ID}?t=${TOKEN}`);
    assert.equal(inviteUrl(ID, 'not a token'), `https://hikeapex.com/i/${ID}`);
  });
});

describe('inviteFromUrl', () => {
  it('reads the app link, the dev link and the site link', () => {
    assert.deepEqual(inviteFromUrl(`apex://friend/${ID}?t=${TOKEN}`), { id: ID, token: TOKEN });
    assert.deepEqual(inviteFromUrl(`exp://192.168.1.4:8081/--/friend/${ID.toUpperCase()}`), { id: ID, token: null });
    assert.deepEqual(inviteFromUrl(`https://hikeapex.com/i/${ID}?ref=x&t=${TOKEN}`), { id: ID, token: TOKEN });
  });
  it('drops a malformed token but keeps the person', () => {
    assert.deepEqual(inviteFromUrl(`apex://friend/${ID}?t=<script>`), { id: ID, token: null });
  });
  it('ignores other links', () => {
    assert.equal(inviteFromUrl('apex://account'), null);
    assert.equal(inviteFromUrl('apex://friend/not-an-id'), null);
    assert.equal(inviteFromUrl(`apex://friend/${ID}extra`), null);
    assert.equal(inviteFromUrl(null), null);
  });
});

describe('parseInviteProgress', () => {
  it('reads the RPC row', () => {
    assert.deepEqual(parseInviteProgress([{ counted: 2, pending: '1', invited_by: ID }]), { counted: 2, pending: 1, invitedBy: ID });
  });
  it('is zero for nothing, junk or negatives', () => {
    assert.deepEqual(parseInviteProgress([]), { counted: 0, pending: 0, invitedBy: null });
    assert.deepEqual(parseInviteProgress(null), { counted: 0, pending: 0, invitedBy: null });
    assert.deepEqual(parseInviteProgress({ counted: -3, pending: 'x', invited_by: '' }), { counted: 0, pending: 0, invitedBy: null });
  });
});

describe('ladder', () => {
  it('unlocks at 1, 3 and 5', () => {
    assert.equal(isUnlocked('topo', 0), false);
    assert.equal(isUnlocked('topo', 1), true);
    assert.equal(isUnlocked('dusk', 2), false);
    assert.equal(isUnlocked('dusk', 3), true);
    assert.equal(isUnlocked('archive', 4), false);
    assert.equal(isUnlocked('archive', 5), true);
  });
  it('names the next one', () => {
    assert.equal(nextReward(0)?.id, 'topo');
    assert.equal(nextReward(1)?.id, 'dusk');
    assert.equal(nextReward(4)?.id, 'archive');
    assert.equal(nextReward(5), null);
  });
});

describe('progressLine', () => {
  it('reads like the plan', () => {
    assert.equal(progressLine({ counted: 2, pending: 0, invitedBy: null }).headline, '2 of 3 friends hiked · next: Dusk and Night flyovers');
    assert.equal(progressLine({ counted: 0, pending: 0, invitedBy: null }).headline, '0 of 1 friend hiked · next: 3D flyovers');
  });
  it('mentions friends who joined but have not hiked', () => {
    assert.match(progressLine({ counted: 0, pending: 1, invitedBy: null }).detail, /1 friend has joined and hasn’t hiked yet/);
    assert.match(progressLine({ counted: 1, pending: 2, invitedBy: null }).detail, /2 friends have joined/);
  });
  it('says when everything is unlocked', () => {
    assert.match(progressLine({ counted: 7, pending: 0, invitedBy: null }).headline, /everything unlocked/);
  });
});

describe('flyover styles', () => {
  it('nothing flies before the first friend; the rest follow the ladder', () => {
    assert.equal(styleUnlocked('satellite', 0), false);
    assert.equal(styleUnlocked('satellite', 1), true);
    assert.equal(styleUnlocked('topo', 0), false);
    assert.equal(styleUnlocked('topo', 1), true);
    assert.equal(styleUnlocked('night', 2), false);
    assert.equal(styleUnlocked('night', 3), true);
  });
  it('a saved pick only counts while it is still unlocked', () => {
    assert.equal(effectiveStyle('night', 3), 'night');
    assert.equal(effectiveStyle('night', 1), 'satellite');
    assert.equal(effectiveStyle('topo', 1), 'topo');
    assert.equal(effectiveStyle('mars', 9), 'satellite');
    assert.equal(effectiveStyle(undefined, 9), 'satellite');
  });
  it('opens at one friend, and only calls it locked when the count is real', () => {
    assert.equal(flyoverAccess({ counted: 0, known: true, failed: false }), 'locked');
    assert.equal(flyoverAccess({ counted: 1, known: true, failed: false }), 'open');
    // A saved count still opens it when the latest check failed.
    assert.equal(flyoverAccess({ counted: 1, known: true, failed: true }), 'open');
    assert.equal(flyoverAccess({ counted: 0, known: false, failed: false }), 'checking');
    assert.equal(flyoverAccess({ counted: 0, known: false, failed: true }), 'failed');
  });
  it('hints what unlocks a style', () => {
    assert.equal(unlockHint('topo'), '1 friend');
    assert.equal(unlockHint('dusk'), '3 friends');
  });
});

describe('who invited you', () => {
  const now = new Date('2026-12-06T12:00:00Z');
  it('is open for 14 days after the account is made', () => {
    assert.equal(canClaimInviter('2026-12-01T12:00:00Z', now), true);
    assert.equal(canClaimInviter('2026-11-22T12:00:01Z', now), true);
    assert.equal(canClaimInviter('2026-11-22T12:00:00Z', now), false);
    assert.equal(canClaimInviter(null, now), false);
    assert.equal(canClaimInviter('not a date', now), false);
  });
  it('uses a recent link, never your own', () => {
    const at = now.getTime();
    const pending = { id: ID, token: TOKEN, at };
    assert.deepEqual(usablePendingInviter(pending, 'me', at + 1000), pending);
    assert.equal(usablePendingInviter(pending, ID, at), null);
    assert.equal(usablePendingInviter(pending, 'me', at + 15 * 86_400_000), null);
    assert.equal(usablePendingInviter(null, 'me'), null);
  });
  it('parses the claim result', () => {
    assert.equal(parseClaimResult('already'), 'already');
    assert.equal(parseClaimResult('too_late'), 'too_late');
    assert.equal(parseClaimResult('claimed'), 'claimed');
    assert.equal(parseClaimResult('requested'), 'requested');
    // Unknown: never claim friendship the server didn't confirm.
    assert.equal(parseClaimResult('???'), 'requested');
  });
});

describe('Switchback archive', () => {
  it('lists past days, newest first, from yesterday', () => {
    assert.deepEqual(archiveDays('2027-03-02', 3), ['2027-03-01', '2027-02-28', '2027-02-27']);
  });
  it('stops at the first day', () => {
    assert.deepEqual(archiveDays('2026-12-03'), ['2026-12-02', '2026-12-01']);
    assert.deepEqual(archiveDays('2026-12-01'), []);
  });
  it('only opens real past days', () => {
    assert.equal(isArchiveDay('2026-12-05', '2026-12-06'), true);
    assert.equal(isArchiveDay('2026-12-06', '2026-12-06'), false);
    assert.equal(isArchiveDay('2025-12-31', '2026-12-06'), false);
    assert.equal(isArchiveDay('nope', '2026-12-06'), false);
  });
});

describe('invite bar', () => {
  it('starts at the first reward', () => {
    const s = inviteBarState({ counted: 0, pending: 0, invitedBy: null });
    assert.deepEqual([s.segments, s.filled, s.pending, s.done], [1, 0, 0, false]);
    assert.equal(s.title, 'Invite a friend, unlock 3D flyovers');
    assert.equal(s.detail, '0 of 1 friend hiked');
  });

  it('counts toward the next reward and shows who joined but has not hiked', () => {
    const s = inviteBarState({ counted: 1, pending: 4, invitedBy: null });
    assert.deepEqual([s.segments, s.filled, s.pending], [3, 1, 2]);
    assert.equal(s.title, '2 more for Dusk and Night flyovers');
    assert.equal(s.detail, '1 of 3 hiked · 2 joined, not hiked yet');
  });

  it('fills up once everything is unlocked', () => {
    const s = inviteBarState({ counted: 7, pending: 1, invitedBy: null });
    assert.deepEqual([s.segments, s.filled, s.pending, s.done], [5, 5, 0, true]);
    assert.equal(s.title, 'Every reward unlocked');
  });
});
