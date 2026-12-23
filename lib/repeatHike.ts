import { order } from './listPlace.ts';

interface RankedRow {
  trail_id: string;
  hike_type: string;
  score: number;
  position: string;
}

export interface PlaceRow {
  trailId: string;
  name: string;
  rank: number;
  score: number;
}

export interface CurrentPlace {
  rank: number;
  total: number;
  /** This trail with the ones just above and below it, best first. */
  rows: PlaceRow[];
}

/**
 * Where a trail you've hiked again already sits on your list. Null when it has
 * no ranking yet. A neighbour this phone has no name for is left out.
 */
export function currentPlace(
  rankings: readonly RankedRow[],
  trailId: string,
  nameOf: (id: string) => string | undefined,
): CurrentPlace | null {
  const list = order(rankings.filter((row) => row.hike_type === 'hike'));
  const at = list.findIndex((row) => row.trail_id === trailId);
  if (at < 0) return null;
  const rows: PlaceRow[] = [];
  for (let i = Math.max(0, at - 1); i <= Math.min(list.length - 1, at + 1); i += 1) {
    const row = list[i]!;
    const name = nameOf(row.trail_id) ?? (i === at ? 'This hike' : undefined);
    if (name) rows.push({ trailId: row.trail_id, name, rank: i + 1, score: row.score });
  }
  return { rank: at + 1, total: list.length, rows };
}
