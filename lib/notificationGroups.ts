/**
 * Shapes the bell list the way Instagram and Strava do: repeats of one thing
 * (likes on one hike, new followers the same day) fold into one row with
 * stacked faces, rows fall under New / This week / Earlier, and a short
 * tally up top counts what you got this week. Pure, so it runs under node tests.
 */
import { dateKey } from './daily/date.ts';
import type { AppNotification, NotificationKind } from './safetyRules.ts';

export interface NotificationGroup {
  /** The newest notification's id; stable while the group grows. */
  id: string;
  kind: NotificationKind;
  /** Newest first. One entry per distinct person. */
  items: AppNotification[];
  latest: AppNotification;
  read: boolean;
}

export interface NotificationSection {
  title: 'New' | 'This week' | 'Earlier';
  groups: NotificationGroup[];
}

export interface WeekTally {
  likes: number;
  comments: number;
  followers: number;
}

const WEEK_MS = 7 * 86_400_000;

/** Kinds that fold together. Comments, replies and tags stay one per row: their words matter. */
function foldKey(n: AppNotification): string | null {
  // Your own calendar day, not UTC's.
  const day = dateKey(new Date(n.createdAt));
  if (n.kind === 'like' && n.postId) return `like:${n.postId}`;
  // "followed you" and "followed you back" read differently, so they fold apart.
  if (n.kind === 'follow' || n.kind === 'friend_request') return `follow:${n.read ? 'read' : 'new'}:${day}`;
  if (n.kind === 'friend_accepted') return `back:${n.read ? 'read' : 'new'}:${day}`;
  if (n.kind === 'group_join' && n.groupId) return `join:${n.groupId}:${day}`;
  return null;
}

export function groupNotifications(list: AppNotification[]): NotificationGroup[] {
  const sorted = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const byKey = new Map<string, NotificationGroup>();
  const groups: NotificationGroup[] = [];
  for (const n of sorted) {
    const key = foldKey(n);
    const open = key ? byKey.get(key) : undefined;
    if (open) {
      if (!open.items.some((item) => item.actorId === n.actorId)) open.items.push(n);
      open.read = open.read && n.read;
      continue;
    }
    const group: NotificationGroup = { id: n.id, kind: n.kind, items: [n], latest: n, read: n.read };
    groups.push(group);
    if (key) byKey.set(key, group);
  }
  return groups;
}

export function sectionNotifications(list: AppNotification[], now: Date = new Date()): NotificationSection[] {
  const fresh: NotificationGroup[] = [];
  const week: NotificationGroup[] = [];
  const earlier: NotificationGroup[] = [];
  for (const group of groupNotifications(list)) {
    if (!group.read) fresh.push(group);
    else if (now.getTime() - Date.parse(group.latest.createdAt) < WEEK_MS) week.push(group);
    else earlier.push(group);
  }
  const out: NotificationSection[] = [];
  if (fresh.length) out.push({ title: 'New', groups: fresh });
  if (week.length) out.push({ title: 'This week', groups: week });
  if (earlier.length) out.push({ title: 'Earlier', groups: earlier });
  return out;
}

export function weekTally(list: AppNotification[], now: Date = new Date()): WeekTally {
  const tally: WeekTally = { likes: 0, comments: 0, followers: 0 };
  for (const n of list) {
    if (now.getTime() - Date.parse(n.createdAt) >= WEEK_MS) continue;
    if (n.kind === 'like' || n.kind === 'comment_like') tally.likes += 1;
    else if (n.kind === 'comment' || n.kind === 'reply') tally.comments += 1;
    else if (n.kind === 'follow' || n.kind === 'friend_request') tally.followers += 1;
  }
  return tally;
}

/** "Maya", "Maya and Jordan", "Maya, Jordan and 3 others". */
export function actorNames(group: NotificationGroup): string {
  const names = group.items.map((n) => n.actorName);
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  const others = names.length - 2;
  return `${names[0]}, ${names[1]} and ${others} ${others === 1 ? 'other' : 'others'}`;
}
