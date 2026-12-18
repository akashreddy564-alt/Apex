/**
 * When to warn that a Switchback streak is about to end: 3 hours before the
 * local midnight that ends it. A streak holds through the day after the last
 * solve (see visibleStreak), so the deadline is the end of that next day.
 * Pure, so it runs under node tests.
 */
import { dateFromKey, dateKey, previousDateKey } from './date.ts';
import type { GameRecord } from './record.ts';

/** Only a streak worth losing gets a warning. */
export const WARN_MIN_STREAK = 2;
/** The warning lands this long before midnight: 9 pm. */
export const WARN_BEFORE_MIDNIGHT_MS = 3 * 3_600_000;

export interface StreakWarning {
  at: Date;
  streak: number;
}

export function streakWarning(record: GameRecord, now: Date = new Date()): StreakWarning | null {
  const last = record.lastSolved;
  if (!last || record.currentStreak < WARN_MIN_STREAK) return null;
  const today = dateKey(now);
  // Solved today: tomorrow is the day that has to be played. Solved yesterday:
  // today is. Anything older already ended the streak.
  let mustPlay: string;
  if (last === today) {
    const tomorrow = dateFromKey(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    mustPlay = dateKey(tomorrow);
  } else if (last === previousDateKey(today)) {
    mustPlay = today;
  } else {
    return null;
  }
  const midnight = dateFromKey(mustPlay);
  midnight.setDate(midnight.getDate() + 1);
  // 9 pm by the wall clock, so a DST change that day doesn't shift it.
  const at = dateFromKey(mustPlay);
  at.setHours(24 - WARN_BEFORE_MIDNIGHT_MS / 3_600_000, 0, 0, 0);
  if (at.getTime() <= now.getTime() || midnight.getTime() <= now.getTime()) return null;
  return { at, streak: record.currentStreak };
}
