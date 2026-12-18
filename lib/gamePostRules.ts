/**
 * Switchback results people shared to their feed, as posts with likes and
 * comments. Pure rules here; the server calls live in lib/gamePosts.ts.
 */

export interface GamePost {
  /** Stable across refetches: one post per person, game and day. */
  id: string;
  ownerId: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  game: string;
  day: string;
  seconds: number | null;
  /** Their Switchback streak that day; null from older app builds. */
  streak: number | null;
  sharedAt: string;
  likeCount: number;
  liked: boolean;
  commentCount: number;
  isMine: boolean;
}

export function gamePostId(ownerId: string, game: string, day: string): string {
  return `game:${ownerId}:${game}:${day}`;
}

export function mapGamePost(row: Record<string, unknown>): GamePost | null {
  const ownerId = typeof row.owner_id === 'string' ? row.owner_id : null;
  const game = typeof row.game === 'string' ? row.game : null;
  const day = typeof row.puzzle_date === 'string' ? row.puzzle_date.slice(0, 10) : null;
  const sharedAt = typeof row.shared_at === 'string' ? row.shared_at : null;
  if (!ownerId || !game || !day || !sharedAt) return null;
  const username = typeof row.username === 'string' ? row.username : 'someone';
  return {
    id: gamePostId(ownerId, game, day),
    ownerId,
    username,
    displayName: typeof row.display_name === 'string' && row.display_name ? row.display_name : username,
    avatarPath: typeof row.avatar_path === 'string' ? row.avatar_path : null,
    game,
    day,
    seconds: typeof row.seconds === 'number' ? row.seconds : null,
    streak: typeof row.streak === 'number' && row.streak > 0 ? row.streak : null,
    sharedAt,
    likeCount: Number(row.likes ?? 0) || 0,
    liked: row.liked === true,
    commentCount: Number(row.comments ?? 0) || 0,
    isMine: row.is_mine === true,
  };
}

export type FeedItem<P> = { kind: 'hike'; post: P; at: string } | { kind: 'game'; post: GamePost; at: string };

/**
 * Hikes and game posts in one list, newest first. Game posts older than the
 * last loaded hike wait until that page loads, so scrolling never reshuffles,
 * unless there are no more hikes to load.
 */
export function mergeFeed<P extends { postedAt: string }>(
  hikes: readonly P[],
  games: readonly GamePost[],
  moreHikes: boolean,
): FeedItem<P>[] {
  const oldest = hikes.length > 0 ? hikes[hikes.length - 1]!.postedAt : null;
  const shown = games.filter((game) => !moreHikes || oldest === null || game.sharedAt >= oldest);
  const items: FeedItem<P>[] = [
    ...hikes.map((post) => ({ kind: 'hike' as const, post, at: post.postedAt })),
    ...shown.map((post) => ({ kind: 'game' as const, post, at: post.sharedAt })),
  ];
  // Stable: equal times keep hikes first.
  return items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => (a.item.at === b.item.at ? a.i - b.i : a.item.at < b.item.at ? 1 : -1))
    .map(({ item }) => item);
}

/** "Akash played Switchback #214" or "You played…". */
export function gamePostLine(post: GamePost, number: number): { who: string; rest: string } {
  return { who: post.isMine ? 'You' : post.displayName, rest: ` played Switchback #${number}` };
}
