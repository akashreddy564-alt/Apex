import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildPastHikeLog } from './pastHike.ts';
import {
  addToBacklog,
  backlogHikeDate,
  backlogSummary,
  bucketCounts,
  estimateComparisons,
  itemToDraft,
  planCommit,
  removeFromBacklog,
  restoreToBacklog,
  summaryLine,
  whenNote,
  withDetails,
  type BacklogItem,
} from './pastBacklog.ts';
import { defaultGoal, weeklyProgress } from './weeklyGoal.ts';

const NOW = new Date(2026, 9, 25, 15, 0, 0);
const KNOWN = [
  { id: 'si', name: 'Mount Si', region: 'North Bend, WA' },
  { id: 'mail', name: 'Mailbox Peak', region: 'North Bend, WA' },
];

function add(name: string, trailId?: string, ranked: string[] = []) {
  return addToBacklog([], KNOWN, { name, trailId }, { kind: 'unset' }, 'k1', new Set(ranked));
}

test('a typed name that matches a known trail uses that trail', () => {
  const result = add('  mount   si ');
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.matchedExisting, true);
  assert.equal(result.item.trailId, 'si');
  assert.equal(result.item.name, 'Mount Si');
  assert.equal(result.item.keepRank, false);
});

test('an already ranked trail is kept unless the hiker ranks it again', () => {
  const result = add('Mailbox Peak', 'mail', ['mail']);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.item.keepRank, true);
  assert.equal(result.item.bucket, null);
});

test('the same trail cannot be added twice, and a blank name is refused', () => {
  const first = add('Mount Si', 'si');
  assert.equal(first.ok, true);
  if (!first.ok) return;
  const again = addToBacklog([first.item], KNOWN, { trailId: 'si', name: 'Mount Si' }, { kind: 'unset' }, 'k2', new Set());
  assert.equal(again.ok, false);
  if (again.ok) return;
  assert.equal(again.reason, 'duplicate');
  const blank = addToBacklog([], KNOWN, { name: '   ' }, { kind: 'unset' }, 'k3', new Set());
  assert.equal(blank.ok, false);
});

test('undo puts a row back, and not on top of a trail added since', () => {
  const first = add('Mount Si', 'si');
  const second = add('Mailbox Peak', 'mail');
  assert.equal(first.ok && second.ok, true);
  if (!first.ok || !second.ok) return;
  const removed = removeFromBacklog([first.item, second.item], first.item.key);
  assert.equal(removed.removed?.index, 0);
  assert.deepEqual(
    restoreToBacklog(removed.items, removed.removed!).map((item) => item.trailId),
    ['si', 'mail'],
  );
  const taken = restoreToBacklog([second.item, first.item], removed.removed!);
  assert.equal(taken.length, 2);
});

test('an undated hike stays out of this week and the feed', () => {
  const date = backlogHikeDate({ kind: 'unset' }, NOW);
  const draft = itemToDraft(sample(date), NOW, { logId: 'log-1', trailId: 'si' });
  assert.ok(draft);
  const log = buildPastHikeLog(draft!);
  assert.ok(log);
  const undated = add('Mount Si', 'si');
  assert.equal(undated.ok, true);
  if (undated.ok) {
    const blank = itemToDraft(undated.item, NOW, { logId: 'log-2', trailId: 'si' });
    assert.equal(blank?.dateUnknown, true);
    assert.equal(buildPastHikeLog(blank!)?.date_unknown, true);
  }
  const progress = weeklyProgress(
    [{ trail_id: 'si', created_at: log!.created_at, distance_km: 10, elevation_gain_m: 400 }],
    () => undefined,
    defaultGoal(),
    NOW,
  );
  assert.equal(progress.hikes, 0);
  assert.equal(whenNote({ kind: 'unset' }, NOW), null);
  assert.equal(whenNote({ kind: 'day', day: NOW }, NOW), 'Counts toward this week.');
});

test('a future day is not saved', () => {
  const item = sample(NOW);
  item.when = { kind: 'day', day: new Date(2026, 9, 26) };
  item.bucket = 'loved';
  const plan = planCommit([item], NOW, () => ({ logId: 'log-1', trailId: 'si' }));
  assert.equal(plan.ready.length, 0);
  assert.equal(plan.blocked.length, 1);
});

test('optional stats are stored, and a kept rank is not placed again', () => {
  let item = sample(NOW);
  item = withDetails(item, { hours: 40, minutes: 90, distanceText: '10.5mi', climbText: '3,281 ft', notes: '  icy  ' });
  assert.equal(item.hours, 23);
  assert.equal(item.minutes, 59);
  assert.equal(item.distanceText, '10.5');
  assert.equal(item.climbText, '3281');
  item.keepRank = true;
  const plan = planCommit([item], NOW, () => ({ logId: 'log-9', trailId: 'ignored' }));
  assert.equal(plan.ready.length, 1);
  assert.equal(plan.ready[0]?.rank, null);
  const draft = plan.ready[0]!.draft;
  assert.equal(draft.trailId, 'si');
  assert.equal(draft.hours, 23);
  assert.ok(Math.abs((draft.distanceKm ?? 0) - 10.5 * 1.609344) < 1e-9);
  assert.equal(draft.elevationGainM, 1000);
  const log = buildPastHikeLog(draft);
  assert.equal(log?.notes, 'icy');
  assert.equal(log?.distance_km, draft.distanceKm);
});

test('rating every new hike is required, and the comparison bound stays logarithmic', () => {
  const first = add('Mount Si', 'si');
  const second = add('Mailbox Peak', 'mail');
  assert.equal(first.ok && second.ok, true);
  if (!first.ok || !second.ok) return;
  const open = backlogSummary([first.item, second.item], bucketCounts([]));
  assert.equal(open.canCommit, false);
  assert.equal(open.label, 'Rate each hike');
  assert.equal(open.missing, 2);

  const rated: BacklogItem[] = [
    { ...first.item, bucket: 'loved' },
    { ...second.item, bucket: 'loved' },
  ];
  const summary = backlogSummary(rated, { loved: 0, fine: 0, disliked: 0 });
  assert.equal(summary.canCommit, true);
  assert.equal(summary.label, 'Rank 2');
  assert.equal(summary.comparisons, 0 + 1);
  assert.equal(summaryLine(summary), '2 to rank · at most 1 comparison');

  const eight = Array.from({ length: 8 }, () => ({ bucket: 'loved' as const }));
  assert.equal(estimateComparisons({ loved: 0, fine: 0, disliked: 0 }, eight), 17);
  assert.ok(summary.comparisons < rated.length * (rated.length - 1));
});

function sample(now: Date): BacklogItem {
  const added = add('Mount Si', 'si');
  if (!added.ok) throw new Error('sample');
  return { ...added.item, when: { kind: 'day', day: now } };
}

test('a past hike keeps its photos, gear, conditions and time', () => {
  const added = add('Mount Si', 'si');
  assert.equal(added.ok, true);
  if (!added.ok) return;
  const item = withDetails(added.item, {
    hours: 3,
    minutes: 45,
    photos: ['photo-1'],
    chips: ['Rocky', 'Muddy'],
    gear: ['Poles'],
    companions: ['Maya'],
  });
  const draft = itemToDraft(item, NOW, { logId: 'log-9', trailId: 'si' });
  assert.ok(draft);
  assert.equal(draft!.hours, 3);
  assert.equal(draft!.minutes, 45);
  assert.deepEqual(draft!.photos, ['photo-1']);
  assert.deepEqual(draft!.terrain, ['Rocky']);
  assert.deepEqual(draft!.conditions, ['Muddy']);
  assert.deepEqual(draft!.gear, ['Poles']);
  assert.deepEqual(draft!.companions, ['Maya']);
});
