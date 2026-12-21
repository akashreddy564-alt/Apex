/**
 * Numbers for Home's dashboard: the "Your week" hero card and the top three
 * trails. Pure, so it runs under node tests.
 */

import { overallByScore } from './ranking.ts';
import { weeklyStreak, weekStart } from './streak.ts';
import { weeklyProgress, type GoalLog, type GoalMetric, type GoalTrail, type WeeklyGoal } from './weeklyGoal.ts';

export interface WeekCard {
  metric: GoalMetric;
  /** Stored units, like `target`: metres for elevation, kilometres for distance. */
  done: number;
  target: number;
  /** 0–100, rounded, capped at 100. */
  percent: number;
  hikes: number;
  /** This week's distance whatever the goal metric, from each hike's own measurement. */
  distanceKm: number;
  streakWeeks: number;
  /** Monday to Sunday: each day's goal metric in stored units, from each hike's own measurement. */
  days: number[];
  /** 0 (Monday) to 6 (Sunday): where today falls in `days`. */
  today: number;
}

export function weekCard(
  logs: readonly GoalLog[],
  trailOf: (id: string) => GoalTrail | undefined,
  goal: WeeklyGoal,
  now: Date = new Date(),
): WeekCard {
  const progress = weeklyProgress(logs, trailOf, goal, now);
  const start = weekStart(now).getTime();
  const nowMs = now.getTime();
  let distanceKm = 0;
  const days = [0, 0, 0, 0, 0, 0, 0];
  for (const log of logs) {
    const at = Date.parse(log.created_at);
    if (!Number.isFinite(at) || at < start || at > nowMs) continue;
    const km = log.distance_km;
    if (km != null && Number.isFinite(km) && km > 0) distanceKm += km;
    const value = goal.metric === 'distance' ? log.distance_km : log.elevation_gain_m;
    if (value != null && Number.isFinite(value) && value > 0) days[(new Date(at).getDay() + 6) % 7] += value;
  }
  return {
    metric: goal.metric,
    done: progress.done,
    target: progress.target,
    percent: Math.round(progress.fraction * 100),
    hikes: progress.hikes,
    distanceKm,
    streakWeeks: weeklyStreak(
      logs.map((log) => log.created_at),
      now,
    ).weeks,
    days,
    today: (now.getDay() + 6) % 7,
  };
}

/** The best `n` rankings by score, best first. */
export function topTrails<T extends { trail_id: string; score: number; position: string }>(rankings: T[], n = 3): T[] {
  return uniqueByTrail(overallByScore(rankings)).slice(0, n);
}

/**
 * One row per trail, keeping the first (best placed). A trail can be ranked
 * twice on a phone (a row saved before sign-in and the synced one), and two
 * rows with one trail would also share a list key.
 */
export function uniqueByTrail<T extends { trail_id: string }>(rows: readonly T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((row) => (seen.has(row.trail_id) ? false : (seen.add(row.trail_id), true)));
}
