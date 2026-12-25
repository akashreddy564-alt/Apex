/**
 * What Home says while it has little to show. A new hiker's feed is empty for
 * one of three reasons, and each has a different first step:
 *   rank   nothing ranked yet: their own past hikes fill Home today
 *   follow no one followed yet
 *   quiet  they follow people who haven't posted
 */
export type FeedStart = 'rank' | 'follow' | 'quiet';

export function feedStart({ ranked, following }: { ranked: number; following: number }): FeedStart {
  if (ranked === 0) return 'rank';
  return following === 0 ? 'follow' : 'quiet';
}

/** Below this many, Home keeps suggesting people between posts. */
export const FOLLOW_TARGET = 5;

/** The post that suggestions go under, or -1 for none. */
export function suggestAfter({ posts, following }: { posts: number; following: number }): number {
  return posts > 0 && following < FOLLOW_TARGET ? 0 : -1;
}
