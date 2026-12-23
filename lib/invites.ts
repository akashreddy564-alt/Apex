/**
 * Invite rewards (plan 2026-12-06, Part B). A friend who joins through your
 * link counts once they record their first hike; the count comes from the
 * server (migration 039, `my_invite_progress`), never from this phone.
 * Pure, so node tests can run it (relative imports only).
 */

export const INVITE_SITE = 'https://hikeapex.com';

const TOKEN = /^[0-9a-f]{24}$/;

/** Your invite token (migration 039): the secret in your link that makes whoever uses it your friend. */
export function isInviteToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN.test(value);
}

/**
 * The link you share: a page on the site with "Open in Apex" and the App
 * Store button. With your token, whoever joins through it becomes your
 * friend straight away; without it (before 039), they send you a request.
 */
export function inviteUrl(id: string, token?: string | null): string {
  return `${INVITE_SITE}/i/${id}${isInviteToken(token) ? `?t=${token}` : ''}`;
}

export type RewardId = 'topo' | 'dusk' | 'archive';

export interface Reward {
  id: RewardId;
  /** Friends who've hiked, needed to unlock it. */
  friends: number;
  /** "3D flyovers": what it unlocks, as a noun. */
  name: string;
  /** One line on what you get. */
  detail: string;
}

/**
 * The ladder, lowest first. Owner's choice (2026-12-06). The first friend opens
 * flyovers altogether, Satellite and Topo (2026-12-23); before that Satellite
 * was free, so the flyover played whether or not anyone had joined.
 */
export const REWARDS: readonly Reward[] = [
  { id: 'topo', friends: 1, name: '3D flyovers', detail: 'Fly your hikes in 3D, on satellite or a trail map.' },
  { id: 'dusk', friends: 3, name: 'Dusk and Night flyovers', detail: 'Golden hour and starlight over your route.' },
  { id: 'archive', friends: 5, name: 'Switchback archive', detail: 'Play any past day’s grid.' },
];

export interface InviteProgress {
  /** Friends who joined through you and recorded a hike. */
  counted: number;
  /** Joined through you, no recorded hike yet. */
  pending: number;
  /** Who invited you, if anyone: you're their Trail buddy. */
  invitedBy: string | null;
}

export const NO_PROGRESS: InviteProgress = { counted: 0, pending: 0, invitedBy: null };

function count(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** One row from `my_invite_progress()` (an array of one, or nothing when signed out). */
export function parseInviteProgress(raw: unknown): InviteProgress {
  const row = Array.isArray(raw) ? raw[0] : raw;
  if (!row || typeof row !== 'object') return NO_PROGRESS;
  const r = row as Record<string, unknown>;
  return {
    counted: count(r.counted),
    pending: count(r.pending),
    invitedBy: typeof r.invited_by === 'string' && r.invited_by.length > 0 ? r.invited_by : null,
  };
}

export function isUnlocked(reward: RewardId, counted: number): boolean {
  const r = REWARDS.find((x) => x.id === reward);
  return r != null && counted >= r.friends;
}

/** The next reward still to win, or null once you have them all. */
export function nextReward(counted: number): Reward | null {
  return REWARDS.find((r) => counted < r.friends) ?? null;
}

/**
 * The progress card's line: "2 of 3 friends hiked · next: Dusk and Night
 * flyovers". Pending friends are mentioned so a fresh invite doesn't look lost.
 */
export function progressLine(p: InviteProgress): { headline: string; detail: string } {
  const next = nextReward(p.counted);
  const waiting =
    p.pending > 0 ? ` ${p.pending} ${p.pending === 1 ? 'friend has' : 'friends have'} joined and ${p.pending === 1 ? 'hasn’t' : 'haven’t'} hiked yet.` : '';
  if (!next) {
    return {
      headline: `${p.counted} friends hiked · everything unlocked`,
      detail: `3D flyovers in every look and the Switchback archive are yours.${waiting}`,
    };
  }
  const friends = next.friends === 1 ? 'friend' : 'friends';
  return {
    headline: `${p.counted} of ${next.friends} ${friends} hiked · next: ${next.name}`,
    detail: `A friend counts when they join with your link and record their first hike.${waiting}`,
  };
}

/**
 * The invite bar on Social: one segment per friend the next reward needs,
 * filled for friends who've hiked, half-lit for friends who joined and
 * haven't hiked yet.
 */
export interface InviteBarState {
  segments: number;
  filled: number;
  pending: number;
  title: string;
  detail: string;
  done: boolean;
}

export function inviteBarState(p: InviteProgress): InviteBarState {
  const next = nextReward(p.counted);
  if (!next) {
    const top = REWARDS[REWARDS.length - 1]!.friends;
    return {
      segments: top,
      filled: top,
      pending: 0,
      title: 'Every reward unlocked',
      detail: 'Keep inviting the people you hike with',
      done: true,
    };
  }
  const filled = Math.min(p.counted, next.friends);
  const pending = Math.min(p.pending, next.friends - filled);
  const left = next.friends - p.counted;
  return {
    segments: next.friends,
    filled,
    pending,
    title: p.counted === 0 ? `Invite a friend, unlock ${next.name}` : `${left} more for ${next.name}`,
    detail:
      pending > 0
        ? `${p.counted} of ${next.friends} hiked · ${pending} joined, not hiked yet`
        : `${p.counted} of ${next.friends} ${next.friends === 1 ? 'friend' : 'friends'} hiked`,
    done: false,
  };
}

// ---------------------------------------------------------------------------
// Flyover map styles
// ---------------------------------------------------------------------------

export type FlyoverStyleId = 'satellite' | 'topo' | 'dusk' | 'night';

export interface FlyoverStyleOption {
  id: FlyoverStyleId;
  label: string;
  /** The reward that unlocks it. */
  reward: RewardId;
}

export const FLYOVER_STYLES: readonly FlyoverStyleOption[] = [
  { id: 'satellite', label: 'Satellite', reward: 'topo' },
  { id: 'topo', label: 'Topo', reward: 'topo' },
  { id: 'dusk', label: 'Dusk', reward: 'dusk' },
  { id: 'night', label: 'Night', reward: 'dusk' },
];

export function isFlyoverStyleId(value: unknown): value is FlyoverStyleId {
  return FLYOVER_STYLES.some((s) => s.id === value);
}

export function styleUnlocked(id: FlyoverStyleId, counted: number): boolean {
  const option = FLYOVER_STYLES.find((s) => s.id === id);
  return option != null && isUnlocked(option.reward, counted);
}

/**
 * Whether flyovers play for you. 'checking' and 'failed' aren't 'locked':
 * someone who earned them is never told to invite a friend because of a slow
 * or missing connection.
 */
export type FlyoverAccess = 'checking' | 'failed' | 'locked' | 'open';

export function flyoverAccess(input: { counted: number; known: boolean; failed: boolean }): FlyoverAccess {
  if (!input.known) return input.failed ? 'failed' : 'checking';
  return isUnlocked('topo', input.counted) ? 'open' : 'locked';
}

/** "3 friends" under a locked style: how many friends need to have hiked. */
export function unlockHint(reward: RewardId): string {
  const r = REWARDS.find((x) => x.id === reward)!;
  return `${r.friends} ${r.friends === 1 ? 'friend' : 'friends'}`;
}

/**
 * The style to fly: your saved pick if you still have it unlocked, otherwise
 * satellite. Only asked once flyovers are open (`flyoverAccess`). Checked
 * against the server's count each time, so a saved pick alone never unlocks
 * anything.
 */
export function effectiveStyle(saved: unknown, counted: number): FlyoverStyleId {
  return isFlyoverStyleId(saved) && styleUnlocked(saved, counted) ? saved : 'satellite';
}

// ---------------------------------------------------------------------------
// "Who invited you?"
// ---------------------------------------------------------------------------

/** You can name who invited you for 14 days after making your account (the server checks too). */
export const CLAIM_DAYS = 14;

export function canClaimInviter(accountCreatedAt: string | null | undefined, now: Date = new Date()): boolean {
  if (!accountCreatedAt) return false;
  const made = Date.parse(accountCreatedAt);
  if (!Number.isFinite(made)) return false;
  return now.getTime() - made < CLAIM_DAYS * 86_400_000;
}

export interface PendingInviter {
  id: string;
  /** The secret from their link, if it had one. */
  token: string | null;
  /** When the link was opened (ms). */
  at: number;
}

/** A link opened before sign-up prefills the step, if it's recent and not your own. */
export function usablePendingInviter(
  pending: PendingInviter | null | undefined,
  myId: string | null,
  now: number = Date.now(),
): PendingInviter | null {
  if (!pending || !pending.id || pending.id === myId) return null;
  if (now - pending.at > CLAIM_DAYS * 86_400_000) return null;
  return pending;
}

/**
 * The inviter in a link that opened Apex: `apex://friend/<id>?t=<token>` from
 * the site's "Open in Apex" button (or the site link itself). Null for
 * anything else; the token is null when missing or malformed.
 */
export function inviteFromUrl(url: string | null | undefined): { id: string; token: string | null } | null {
  if (!url) return null;
  const match = /\/(?:friend|i)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i.exec(url);
  if (!match) return null;
  const t = /[?&]t=([^&#]*)/.exec(url)?.[1]?.toLowerCase() ?? null;
  return { id: match[1]!.toLowerCase(), token: isInviteToken(t) ? t : null };
}

/** 'claimed': friends now. 'requested': recorded, and they have a friend request to accept. */
export type ClaimResult = 'claimed' | 'requested' | 'already' | 'too_late';

export function parseClaimResult(raw: unknown): ClaimResult {
  return raw === 'claimed' || raw === 'requested' || raw === 'already' || raw === 'too_late' ? raw : 'requested';
}

// ---------------------------------------------------------------------------
// Switchback archive
// ---------------------------------------------------------------------------

/** Switchback's first public day (#1); the archive goes no further back. Same as SWITCHBACK_FIRST_DAY. */
export const TRAILWORDS_FIRST_DAY = '2026-12-01';

function keyOf(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

/** Past days, newest first: yesterday back to the first day, at most `limit`. */
export function archiveDays(today: string, limit = 60): string[] {
  const [y, m, d] = today.split('-').map(Number);
  const day = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  const out: string[] = [];
  while (out.length < limit) {
    day.setDate(day.getDate() - 1);
    const key = keyOf(day);
    if (key < TRAILWORDS_FIRST_DAY) break;
    out.push(key);
  }
  return out;
}

/** A past day you may open: a real date, before today, not before the first day. */
export function isArchiveDay(date: string, today: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date < today && date >= TRAILWORDS_FIRST_DAY;
}
