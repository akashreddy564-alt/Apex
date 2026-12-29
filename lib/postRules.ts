import type { Bucket } from './ranking.ts';

/**
 * Every hike posts, ranked or not, past or present, unless hidden from the
 * feed. A batch of past hikes logged together is one post.
 */
export function shouldPost(log: { hidden?: boolean | null }): boolean {
  return log.hidden !== true;
}

export interface FeedPost {
  id: string;
  authorId: string;
  username: string;
  displayName: string;
  trailId: string;
  trailName: string;
  region: string;
  /** Null for a hike posted without a ranking. */
  bucket: Bucket | null;
  score: number;
  bucketSize: number;
  hikedAt: string;
  /** Logged more than a day after it was hiked. */
  isPast: boolean;
  /** Hikes in this post: 1, or more for a batch of past hikes logged together. */
  batchCount: number;
  /** Up to three of the batch's other trails, newest first. */
  batchTrailNames: string[];
  postedAt: string;
  durationSeconds: number | null;
  distanceKm: number | null;
  elevationGainM: number | null;
  notes: string | null;
  photos: string[];
  /** [lon, lat] points, already trimmed by the server. Empty when there's no route to show. */
  route: [number, number][];
  likeCount: number;
  commentCount: number;
  liked: boolean;
  isMine: boolean;
  terrain: string[];
  conditions: string[];
  gear: string[];
  /** Who they hiked with (friends or people they follow), minus anyone you've blocked. */
  companions: { id: string; username: string; displayName: string }[];
  /** Where the trail landed on the poster's list when they posted. Null on posts from before 028. */
  listRank: number | null;
  listSize: number | null;
  /** The trails just above and below it then; null when hidden from you or there wasn't one. */
  aboveTrailName: string | null;
  belowTrailName: string | null;
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

function companionsOf(value: unknown): FeedPost['companions'] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = item as Record<string, unknown> | null;
    if (!row || typeof row.id !== 'string' || typeof row.username !== 'string') return [];
    return [{ id: row.id, username: row.username, displayName: typeof row.display_name === 'string' ? row.display_name : row.username }];
  });
}

function num(value: unknown): number | null {
  if (value == null) return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function routePoints(value: unknown): [number, number][] {
  if (!value || typeof value !== 'object') return [];
  const geo = value as { type?: unknown; coordinates?: unknown };
  if (geo.type !== 'LineString' || !Array.isArray(geo.coordinates)) return [];
  return geo.coordinates.flatMap((point) => {
    if (!Array.isArray(point)) return [];
    const [lon, lat] = point as unknown[];
    return typeof lon === 'number' && typeof lat === 'number' ? [[lon, lat] as [number, number]] : [];
  });
}

const BUCKETS = new Set(['loved', 'fine', 'disliked']);

/** One row of `feed_posts()`. Null when the row is unusable. */
export function mapFeedPost(row: Record<string, unknown>): FeedPost | null {
  if (typeof row.post_id !== 'string' || typeof row.username !== 'string') return null;
  if (row.bucket != null && (typeof row.bucket !== 'string' || !BUCKETS.has(row.bucket))) return null;
  return {
    id: row.post_id,
    authorId: String(row.author_id ?? ''),
    username: row.username,
    displayName: typeof row.display_name === 'string' ? row.display_name : row.username,
    trailId: String(row.trail_id ?? ''),
    trailName: typeof row.trail_name === 'string' ? row.trail_name : 'A hike',
    region: typeof row.region === 'string' ? row.region : '',
    bucket: row.bucket == null ? null : (row.bucket as Bucket),
    score: num(row.score) ?? 0,
    bucketSize: Math.max(1, num(row.bucket_size) ?? 1),
    // Null for a hike logged without a day: the card shows no date.
    hikedAt: row.hiked_at == null ? '' : String(row.hiked_at),
    postedAt: String(row.posted_at ?? ''),
    isPast: row.is_past === true,
    batchCount: Math.max(1, num(row.batch_count) ?? 1),
    batchTrailNames: strings(row.batch_trail_names),
    // 0 means the hiker left the time out: show none rather than "0m".
    durationSeconds: num(row.duration_seconds) || null,
    distanceKm: num(row.distance_km),
    elevationGainM: num(row.elevation_gain_m),
    notes: typeof row.notes === 'string' && row.notes.trim() ? row.notes.trim() : null,
    photos: Array.isArray(row.photos) ? row.photos.filter((p): p is string => typeof p === 'string') : [],
    route: routePoints(row.route),
    likeCount: num(row.like_count) ?? 0,
    commentCount: num(row.comment_count) ?? 0,
    liked: row.liked === true,
    isMine: row.is_mine === true,
    terrain: strings(row.terrain),
    conditions: strings(row.conditions),
    gear: strings(row.gear),
    companions: companionsOf(row.companions),
    listRank: num(row.list_rank),
    listSize: num(row.list_size),
    aboveTrailName: typeof row.above_trail_name === 'string' ? row.above_trail_name : null,
    belowTrailName: typeof row.below_trail_name === 'string' ? row.below_trail_name : null,
  };
}

export interface MyRankedTrail {
  trailId: string;
  name: string;
  bucket: Bucket;
  score: number;
  /** Tie-breaker inside a score, for "You have it at #5". */
  position?: string;
}

const NEIGHBOURS: Record<Bucket, Bucket[]> = {
  loved: ['loved', 'fine'],
  fine: ['loved', 'fine', 'disliked'],
  disliked: ['fine', 'disliked'],
};

/**
 * "Ranked above your Mount Si": compares a friend's score with your own
 * rankings. Only once they have 3 hikes in that bucket, only against trails you ranked in the same
 * or a neighbouring bucket, and never against the same trail.
 */
export function comparisonTag(post: Pick<FeedPost, 'trailId' | 'bucket' | 'score' | 'bucketSize' | 'isMine'>, mine: MyRankedTrail[]): string | null {
  const bucket = post.bucket;
  if (post.isMine || bucket == null || post.bucketSize < 3) return null;
  const nearby = mine.filter(
    (row) => row.trailId !== post.trailId && NEIGHBOURS[bucket].includes(row.bucket),
  );
  if (nearby.length === 0) return null;
  const below = nearby.filter((row) => row.score < post.score).sort((a, b) => b.score - a.score)[0];
  if (below) return `Ranked above your ${below.name}`;
  const above = nearby.filter((row) => row.score > post.score).sort((a, b) => a.score - b.score)[0];
  return above ? `Ranked below your ${above.name}` : null;
}

/** "Today", "Yesterday", "Saturday" within a week, then "Oct 12". */
export function hikeDayLabel(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(at)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return at.toLocaleDateString('en-US', { weekday: 'long' });
  return at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Where "You're all caught up" goes: before the first post you'd already seen
 * last time you left Home. Null when everything is new or nothing is.
 */
export function caughtUpIndex(postedAts: string[], seenUpTo: string | null): number | null {
  if (!seenUpTo) return null;
  const seen = Date.parse(seenUpTo);
  if (!Number.isFinite(seen)) return null;
  const index = postedAts.findIndex((at) => Date.parse(at) <= seen);
  return index > 0 ? index : null;
}

/**
 * The post's headline after the name: "ranked Mount Si", "hiked Mount Si",
 * "logged a past hike at Mount Si", or "logged 12 past hikes" (then the trails).
 */
export function postVerb(post: Pick<FeedPost, 'bucket' | 'isPast' | 'batchCount'>): { before: string; showTrail: boolean } {
  if (post.batchCount > 1) return { before: ` logged ${post.batchCount} past hikes`, showTrail: false };
  if (post.isPast) return { before: ' logged a past hike at ', showTrail: true };
  return { before: post.bucket ? ' ranked ' : ' hiked ', showTrail: true };
}

/** "Mount Si, Rattlesnake Ledge, Poo Poo Point and 9 more" for a batch post. */
export function batchLine(post: Pick<FeedPost, 'trailName' | 'batchCount' | 'batchTrailNames'>): string | null {
  if (post.batchCount <= 1) return null;
  const names = [post.trailName, ...post.batchTrailNames.filter((name) => name && name !== post.trailName)].slice(0, 3);
  const more = post.batchCount - names.length;
  return more > 0 ? `${names.join(', ')} and ${more} more` : names.join(', ');
}
