/**
 * Today's field: how many readings everyone used. Pure, so the mock average
 * and the "top percent" math run in tests without Supabase.
 */

import { rngFor } from '../daily/random.ts';

export const BUCKETS = 8;

export interface PeakField {
  players: number;
  /** One decimal. Zero when nobody has a score. */
  avg: number;
  yours: number | null;
  /** Players whose reading count is as low as yours, as a percent. */
  topPercent: number | null;
  /** Index 0 is 1 reading, index 7 is 8 or more. */
  buckets: number[];
}

export function emptyBuckets(): number[] {
  return Array.from({ length: BUCKETS }, () => 0);
}

export function bucketIndex(readings: number): number {
  const whole = Math.round(readings);
  return Math.min(BUCKETS, Math.max(1, whole)) - 1;
}

/** Share of the field that scored as well as `yours` or better (fewer readings). */
export function topShare(buckets: readonly number[], yours: number): number {
  const players = buckets.reduce((sum, count) => sum + count, 0);
  if (players <= 0) return 100;
  const cap = bucketIndex(yours);
  let asGood = 0;
  for (let index = 0; index <= cap; index++) asGood += buckets[index] ?? 0;
  return Math.max(1, Math.min(100, Math.round((100 * asGood) / players)));
}

export function summarize(buckets: readonly number[], yours: number | null): PeakField {
  const safe = emptyBuckets();
  buckets.forEach((count, index) => {
    if (index < BUCKETS && count > 0) safe[index] = count;
  });
  const players = safe.reduce((sum, count) => sum + count, 0);
  const total = safe.reduce((sum, count, index) => sum + count * (index + 1), 0);
  const avg = players === 0 ? 0 : Math.round((total / players) * 10) / 10;
  return {
    players,
    avg,
    yours,
    topPercent: yours == null || players === 0 ? null : topShare(safe, yours),
    buckets: safe,
  };
}

/** Fold this phone's score into a field that does not already contain it. */
export function withPlayer(field: PeakField, readings: number): PeakField {
  if (field.yours != null) return field;
  const buckets = [...field.buckets];
  const index = bucketIndex(readings);
  buckets[index] = (buckets[index] ?? 0) + 1;
  return summarize(buckets, readings);
}

/** Same crowd every phone, for the day, when there is no server. */
export function mockField(date: string): PeakField {
  const rng = rngFor(date, 'peakline-field');
  const players = 64 + Math.floor(rng() * 80);
  const weights = [1, 4, 10, 18, 20, 12, 6, 3];
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const buckets = emptyBuckets();
  let left = players;
  for (let index = 0; index < BUCKETS - 1; index++) {
    const count = Math.min(left, Math.round((players * weights[index]!) / weightSum));
    buckets[index] = count;
    left -= count;
  }
  buckets[BUCKETS - 1] = left;
  return summarize(buckets, null);
}

export function formatStanding(field: PeakField): string {
  if (field.yours == null) {
    return field.players === 0 ? 'No readings yet' : `${field.players} hikers · avg ${field.avg.toFixed(1)}`;
  }
  const top = field.topPercent == null ? '' : ` · Top ${field.topPercent}%`;
  return `You: ${field.yours} · Avg: ${field.avg.toFixed(1)}${top}`;
}

export function parsePeakField(raw: unknown): PeakField | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const buckets = Array.isArray(record.buckets) ? record.buckets.map((value) => (typeof value === 'number' && value > 0 ? Math.round(value) : 0)) : [];
  if (buckets.length === 0) return null;
  const yours = typeof record.yours === 'number' ? Math.round(record.yours) : null;
  return summarize(buckets, yours);
}
