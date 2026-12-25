import type { Bucket } from './ranking.ts';

/**
 * Bringing a list from hikeapex.com/georgia into your rankings. The page knows
 * the order, not how good each hike was, so every hike gets one tap for that.
 */

export type Ratings = Record<string, Bucket>;

/**
 * Rates one hike. Loving a hike says the same of the ones above it, and not
 * liking one says the same of the ones below, so those fill in by themselves.
 * Only blanks are filled: a rating already given never changes.
 */
export function rate(order: readonly string[], ratings: Ratings, trailId: string, bucket: Bucket): Ratings {
  const next: Ratings = { ...ratings, [trailId]: bucket };
  const at = order.indexOf(trailId);
  order.forEach((id, i) => {
    if (next[id]) return;
    if ((bucket === 'loved' && i < at) || (bucket === 'disliked' && i > at)) next[id] = bucket;
  });
  return next;
}

export interface ImportSplit {
  /** To rate and rank, best first. */
  toRank: string[];
  /** Already in your rankings: left exactly where they are. */
  kept: string[];
  /** Hiked but not placed: logged, to rank whenever. */
  toLog: string[];
}

/** What a list would add, given what you've already ranked and logged. `known` is the trails that loaded. */
export function splitList(
  list: { ranked: readonly string[]; rest: readonly string[] },
  { ranked, logged, known }: { ranked: ReadonlySet<string>; logged: ReadonlySet<string>; known: ReadonlySet<string> },
): ImportSplit {
  const all = [...list.ranked, ...list.rest];
  return {
    toRank: list.ranked.filter((id) => known.has(id) && !ranked.has(id)),
    kept: all.filter((id) => ranked.has(id)),
    toLog: list.rest.filter((id) => known.has(id) && !ranked.has(id) && !logged.has(id)),
  };
}
