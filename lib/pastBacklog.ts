import { milesToKm, toFeet } from './format.ts';
import { splitChips } from './hikeDetails.ts';
import { LIMITS, sanitizeOptional } from './sanitize.ts';
import {
  hikeTimestamp,
  isFutureDay,
  localDay,
  type PastHikeDraft,
} from './pastHike.ts';
import { BUCKETS, BUCKET_BANDS, expectedComparisons, type Bucket } from './ranking.ts';
import { weekStart } from './streak.ts';
import { cleanTrailName, USER_TRAIL_REGION } from './userTrail.ts';

/** How a past hike is dated. Unset stays off this week and off the feed. */
export interface BacklogWhen {
  kind: 'unset' | 'last-year' | 'day';
  day?: Date;
}

export interface BacklogItem {
  key: string;
  /** Empty until a typed trail is created on save. */
  trailId: string;
  name: string;
  region: string;
  when: BacklogWhen;
  /** Null while the hiker has not picked, or when they are keeping an old rank. */
  bucket: Bucket | null;
  /** Already ranked, and this batch should not place it again. */
  keepRank: boolean;
  hours: number;
  minutes: number;
  notes: string;
  /** Miles, as typed. Blank means the hiker left it out. */
  distanceText: string;
  /** Feet, as typed. */
  climbText: string;
  /** Local photo URIs, uploaded with the hike. */
  photos: string[];
  /** Terrain and condition chips, as the details picker keeps them. */
  chips: string[];
  gear: string[];
  companions: string[];
  /** "City, State" as typed or picked, for a trail that has no place yet. */
  place?: string;
}

/** What a row's details can change. */
export type BacklogPatch = Partial<
  Pick<BacklogItem, 'hours' | 'minutes' | 'notes' | 'distanceText' | 'climbText' | 'photos' | 'chips' | 'gear' | 'companions' | 'place'>
>;

export interface KnownTrail {
  id: string;
  name: string;
  region: string;
}

export interface AddBacklogInput {
  trailId?: string;
  name: string;
  region?: string;
}

export type AddBacklogResult =
  | { ok: true; item: BacklogItem; matchedExisting: boolean }
  | { ok: false; reason: 'empty' | 'duplicate'; name: string };

export interface BacklogSummary {
  count: number;
  toRank: number;
  kept: number;
  missing: number;
  /** Worst-case binary comparisons for the hikes that will be ranked. */
  comparisons: number;
  canCommit: boolean;
  label: string;
}

const EMPTY_COUNTS: Record<Bucket, number> = { loved: 0, fine: 0, disliked: 0 };

function copyWhen(when: BacklogWhen): BacklogWhen {
  if (when.kind === 'day' && when.day) return { kind: 'day', day: new Date(when.day.getTime()) };
  return { kind: when.kind === 'last-year' ? 'last-year' : 'unset' };
}

function nameKey(name: string): string {
  return name.trim().toLocaleLowerCase('en-US');
}

/** January 1 or July 1 of the previous year, or the chosen day. */
export function backlogHikeDate(when: BacklogWhen, now: Date): Date {
  if (when.kind === 'day' && when.day) return localDay(when.day);
  const year = now.getFullYear() - 1;
  if (when.kind === 'last-year') return new Date(year, 6, 1);
  return new Date(year, 0, 1);
}

export function backlogDateLabel(when: BacklogWhen): string {
  if (when.kind === 'last-year') return 'Last year';
  if (when.kind === 'day' && when.day) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[when.day.getMonth()]} ${when.day.getDate()}, ${when.day.getFullYear()}`;
  }
  return 'No date';
}

/** A line when this date would move the week. Null when it would not. (Every hike posts now.) */
export function whenNote(when: BacklogWhen, now: Date = new Date()): string | null {
  const stamp = hikeTimestamp(backlogHikeDate(when, now), now, 0);
  const at = Date.parse(stamp);
  const week = Number.isFinite(at) && at >= weekStart(now).getTime() && at <= now.getTime();
  return week ? 'Counts toward this week.' : null;
}

export function cleanMeasure(raw: string, decimals: boolean): string {
  const cleaned = raw.replace(decimals ? /[^0-9.]/g : /[^0-9]/g, '');
  if (!decimals) return cleaned.slice(0, 5);
  const [whole, ...rest] = cleaned.split('.');
  if (rest.length === 0) return (whole ?? '').slice(0, 6);
  return `${whole ?? ''}.${rest.join('')}`.slice(0, 6);
}

export function withDetails(
  item: BacklogItem,
  patch: BacklogPatch,
): BacklogItem {
  const hours = patch.hours == null ? item.hours : Math.min(23, Math.max(0, Math.floor(patch.hours)));
  const minutes = patch.minutes == null ? item.minutes : Math.min(59, Math.max(0, Math.floor(patch.minutes)));
  const notes = patch.notes == null ? item.notes : patch.notes.slice(0, LIMITS.notes.max);
  return {
    ...item,
    hours: Number.isFinite(hours) ? hours : 0,
    minutes: Number.isFinite(minutes) ? minutes : 0,
    notes,
    distanceText: patch.distanceText == null ? item.distanceText : cleanMeasure(patch.distanceText, true),
    climbText: patch.climbText == null ? item.climbText : cleanMeasure(patch.climbText, false),
    photos: patch.photos ?? item.photos,
    chips: patch.chips ?? item.chips,
    gear: patch.gear ?? item.gear,
    companions: patch.companions ?? item.companions,
    place: patch.place == null ? item.place : patch.place.slice(0, 80),
  };
}

/**
 * Add one trail to the batch. The same trail cannot be added twice.
 * A typed name that matches a trail already on the phone uses that trail.
 */
export function addToBacklog(
  items: readonly BacklogItem[],
  known: readonly KnownTrail[],
  input: AddBacklogInput,
  when: BacklogWhen,
  key: string,
  rankedIds: ReadonlySet<string>,
): AddBacklogResult {
  const typed = cleanTrailName(input.name);
  if (!typed && !input.trailId) return { ok: false, reason: 'empty', name: '' };

  let trailId = input.trailId ?? '';
  let name = typed ?? input.name.trim();
  let region = input.region?.trim() || USER_TRAIL_REGION;
  let matchedExisting = false;

  if (!trailId && typed) {
    const found = known.find((trail) => nameKey(trail.name) === nameKey(typed));
    if (found) {
      trailId = found.id;
      name = found.name;
      region = found.region || USER_TRAIL_REGION;
      matchedExisting = true;
    }
  } else if (trailId) {
    const found = known.find((trail) => trail.id === trailId);
    if (found) {
      name = found.name;
      region = found.region || region;
    }
  }

  const duplicate = items.some(
    (item) => (trailId && item.trailId === trailId) || nameKey(item.name) === nameKey(name),
  );
  if (duplicate) return { ok: false, reason: 'duplicate', name };

  return {
    ok: true,
    matchedExisting,
    item: {
      key,
      trailId,
      name,
      region,
      when: copyWhen(when),
      bucket: null,
      keepRank: trailId ? rankedIds.has(trailId) : false,
      hours: 0,
      minutes: 0,
      notes: '',
      distanceText: '',
      climbText: '',
      photos: [],
      chips: [],
      gear: [],
      companions: [],
    },
  };
}

export function removeFromBacklog(
  items: readonly BacklogItem[],
  key: string,
): { items: BacklogItem[]; removed: { item: BacklogItem; index: number } | null } {
  const index = items.findIndex((item) => item.key === key);
  if (index < 0) return { items: [...items], removed: null };
  const next = [...items];
  const [item] = next.splice(index, 1);
  return { items: next, removed: item ? { item, index } : null };
}

/** Put a removed row back. Refuses it when that trail was added again since. */
export function restoreToBacklog(
  items: readonly BacklogItem[],
  removed: { item: BacklogItem; index: number },
): BacklogItem[] {
  const taken = items.some(
    (item) =>
      (removed.item.trailId && item.trailId === removed.item.trailId) ||
      nameKey(item.name) === nameKey(removed.item.name),
  );
  if (taken) return [...items];
  const next = [...items];
  const index = Math.max(0, Math.min(removed.index, next.length));
  next.splice(index, 0, removed.item);
  return next;
}

export function bucketCounts(rows: readonly { bucket: string; hike_type?: string }[]): Record<Bucket, number> {
  const counts = { ...EMPTY_COUNTS };
  for (const row of rows) {
    if (row.hike_type && row.hike_type !== 'hike') continue;
    if (row.bucket === 'loved' || row.bucket === 'fine' || row.bucket === 'disliked') counts[row.bucket] += 1;
  }
  return counts;
}

/** Worst-case comparisons if each new hike is binary-inserted into its bucket. */
export function estimateComparisons(
  existing: Record<Bucket, number>,
  steps: readonly { bucket: Bucket }[],
): number {
  const size: Record<Bucket, number> = { ...existing };
  let total = 0;
  for (const step of steps) {
    total += expectedComparisons(size[step.bucket]);
    size[step.bucket] += 1;
  }
  return total;
}

export function backlogSummary(items: readonly BacklogItem[], existing: Record<Bucket, number>): BacklogSummary {
  const steps: { bucket: Bucket }[] = [];
  let kept = 0;
  let missing = 0;
  for (const item of items) {
    if (item.keepRank) {
      kept += 1;
      continue;
    }
    if (!item.bucket) {
      missing += 1;
      continue;
    }
    steps.push({ bucket: item.bucket });
  }
  const comparisons = estimateComparisons(existing, steps);
  const canCommit = items.length > 0 && missing === 0;
  let label = 'Add a hike';
  if (items.length > 0 && missing > 0) label = 'Rate each hike';
  else if (canCommit && steps.length === 0) label = items.length === 1 ? 'Save hike' : `Save ${items.length}`;
  else if (canCommit) label = steps.length === 1 ? 'Rank hike' : `Rank ${steps.length}`;
  return {
    count: items.length,
    toRank: steps.length,
    kept,
    missing,
    comparisons,
    canCommit,
    label,
  };
}

/** One line under the title. Empty, unfinished, and ready each get their own. */
export function summaryLine(summary: BacklogSummary): string {
  if (summary.count === 0) return 'Trails you hiked before this app.';
  if (summary.missing > 0) return `${summary.count} added · rate each one`;
  if (summary.toRank === 0) return summary.kept === 1 ? '1 already ranked' : `${summary.kept} already ranked`;
  const bound = summary.comparisons === 1 ? 'at most 1 comparison' : `at most ${summary.comparisons} comparisons`;
  return `${summary.toRank} to rank · ${bound}`;
}

export function itemToDraft(
  item: BacklogItem,
  now: Date,
  ids: { logId: string; trailId: string },
): PastHikeDraft | null {
  if (!ids.trailId) return null;
  const hikedOn = backlogHikeDate(item.when, now);
  if (isFutureDay(hikedOn, now)) return null;
  const miles = item.distanceText.trim() === '' ? null : Number(item.distanceText);
  const feet = item.climbText.trim() === '' ? null : Number(item.climbText);
  const notes = sanitizeOptional(item.notes, LIMITS.notes) ?? '';
  const { terrain, conditions } = splitChips(item.chips);
  return {
    id: ids.logId,
    trailId: ids.trailId,
    hikedOn,
    hours: item.hours,
    minutes: item.minutes,
    notes,
    distanceKm: miles != null && Number.isFinite(miles) ? milesToKm(miles) : null,
    elevationGainM: feet != null && Number.isFinite(feet) ? Math.round(feet / toFeet(1)) : null,
    terrain,
    conditions,
    gear: item.gear,
    companions: item.companions,
    photos: item.photos,
    dateUnknown: item.when.kind === 'unset',
    now,
  };
}

export interface PlannedRow {
  item: BacklogItem;
  draft: PastHikeDraft;
  /** Null when the existing rank is kept. */
  rank: Bucket | null;
}

/** Rows that can be saved. Anything without a rating, and any future day, is blocked. */
export function planCommit(
  items: readonly BacklogItem[],
  now: Date,
  ids: (item: BacklogItem) => { logId: string; trailId: string },
): { ready: PlannedRow[]; blocked: BacklogItem[] } {
  const ready: PlannedRow[] = [];
  const blocked: BacklogItem[] = [];
  for (const item of items) {
    if (!item.keepRank && !item.bucket) {
      blocked.push(item);
      continue;
    }
    const assigned = ids(item);
    const draft = itemToDraft(item, now, {
      logId: assigned.logId,
      trailId: item.trailId || assigned.trailId,
    });
    if (!draft || (!item.bucket && !item.keepRank)) {
      blocked.push(item);
      continue;
    }
    ready.push({ item, draft, rank: item.keepRank ? null : item.bucket });
  }
  return { ready, blocked };
}

export function isBucketId(value: string): value is Bucket {
  return (BUCKETS as readonly string[]).includes(value);
}

export function rankedTrailLabel(bucket: Bucket, ordinal: number): string {
  return `On your list · #${ordinal} ${BUCKET_BANDS[bucket].label}`;
}
