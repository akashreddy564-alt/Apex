/**
 * What the Week ring home-screen widget shows, worked out on the phone.
 * The widget can't compute anything itself, so the app hands it a timeline:
 * now, and next Monday at midnight (an empty ring for the new week), so it
 * never shows last week's progress after the week turns over. Pure.
 */

import type { FeedPost } from './postRules.ts';
import { weekStart, weeklyStreak } from './streak.ts';
import { formatAmount, weeklyProgress, type GoalLog, type WeeklyGoal } from './weeklyGoal.ts';

export type WeekMood = 'proud' | 'ready' | 'nudge';

export interface WeekWidgetProps {
  /** "6.2" or "1,240". */
  done: string;
  /** "10" or "3,000". */
  target: string;
  unit: 'mi' | 'ft';
  /** 0–1. */
  fraction: number;
  /** Weeks in a row with a hike; 0 hides it. */
  streak: number;
  hikes: number;
  /** Whether the ring is the distance blue or climb brown. */
  metric: 'distance' | 'elevation';
  /** The goat's face. */
  mood: WeekMood;
  /** "7 mi to go · 6 days", "8 mi left · 2 days", "Goal met · 3 wk streak". */
  line: string;
  /** file:// URI of the goat picture for this mood, or null before it's saved. */
  goat: string | null;
  /** "Maya · Mist Trail · 4.1 mi", or null. */
  friend: string | null;
}

/** What the widget needs from outside the week's own numbers. */
export interface WeekWidgetExtras {
  friend: string | null;
  goatFor: (mood: WeekMood) => string | null;
}

/** Days left in the week, today included: 7 on Monday, 1 on Sunday. */
function daysLeft(now: Date): number {
  const day = now.getDay();
  return day === 0 ? 1 : 8 - day;
}

/**
 * Proud once the goal is met. A nudge when it's the last two days, or
 * Thursday on with no hike yet. Otherwise ready.
 */
export function weekMood(fraction: number, hikes: number, left: number): WeekMood {
  if (fraction >= 1) return 'proud';
  if (left <= 2 || (hikes === 0 && left <= 4)) return 'nudge';
  return 'ready';
}

const FRIEND_DAYS_MS = 7 * 86_400_000;
const KM_PER_MILE = 1.609344;

/** The newest hike someone else posted in the past week, as one short line. */
export function friendLine(posts: readonly FeedPost[], now: Date): string | null {
  const since = now.getTime() - FRIEND_DAYS_MS;
  const newest = posts
    .filter((p) => !p.isMine && Date.parse(p.hikedAt) >= since)
    .sort((a, b) => Date.parse(b.postedAt) - Date.parse(a.postedAt))[0];
  if (!newest) return null;
  const who = newest.displayName.trim().split(/\s+/)[0] || newest.username;
  const name = newest.trailName.trim();
  const trail = name.length > 22 ? `${name.slice(0, 22).trimEnd()}…` : name;
  const miles = newest.distanceKm != null && newest.distanceKm > 0 ? ` · ${(newest.distanceKm / KM_PER_MILE).toFixed(1)} mi` : '';
  return `${who} · ${trail}${miles}`;
}

export interface WidgetEntry {
  date: Date;
  props: WeekWidgetProps;
}

function propsAt(logs: readonly GoalLog[], goal: WeeklyGoal, now: Date, extras: WeekWidgetExtras): WeekWidgetProps {
  const progress = weeklyProgress(logs, () => undefined, goal, now);
  const streak = weeklyStreak(
    logs.map((l) => l.created_at),
    now,
  );
  const unit = goal.metric === 'distance' ? 'mi' : 'ft';
  const left = daysLeft(now);
  const mood = weekMood(progress.fraction, progress.hikes, left);
  const remaining = `${formatAmount(goal.metric, Math.max(0, goal.target - progress.done))} ${unit}`;
  const days = `${left} ${left === 1 ? 'day' : 'days'}`;
  const line =
    mood === 'proud'
      ? streak.weeks > 0
        ? `Goal met · ${streak.weeks} wk streak`
        : 'Goal met'
      : mood === 'nudge'
        ? `${remaining} left · ${days}`
        : `${remaining} to go · ${days}`;
  return {
    done: formatAmount(goal.metric, progress.done),
    target: formatAmount(goal.metric, goal.target),
    unit,
    fraction: Math.round(progress.fraction * 1000) / 1000,
    streak: streak.weeks,
    hikes: progress.hikes,
    metric: goal.metric,
    mood,
    line,
    goat: extras.goatFor(mood),
    friend: extras.friend,
  };
}

/** The timeline: this week as it stands, then each midnight up to and including next Monday's fresh week. */
export function weekWidgetTimeline(
  logs: readonly GoalLog[],
  goal: WeeklyGoal,
  now: Date = new Date(),
  extras: WeekWidgetExtras = { friend: null, goatFor: () => null },
): WidgetEntry[] {
  const monday = weekStart(now);
  monday.setDate(monday.getDate() + 7);
  const entries: WidgetEntry[] = [{ date: now, props: propsAt(logs, goal, now, extras) }];
  for (let i = 1; ; i++) {
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    if (midnight > monday) break;
    entries.push({
      date: midnight,
      props: propsAt(logs, goal, midnight, extras),
    });
  }
  return entries;
}
