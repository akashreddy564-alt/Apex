import { CATALOG_TRAILS } from '@/lib/catalog';
import { fetchCatalogTrails, popularNear } from '@/lib/catalogRemote';
import { distanceM } from '@/lib/catalogRoute';
import { trailsNear } from '@/lib/trailSearch';
import { dedupeHits } from '@/lib/trailSearchRules';
import { within } from '@/lib/within';
import { useTrailCache } from '@/stores/trailCache';
import type { Trail } from '@/types/trail';

/** Picks the trails for Home's nearby row. Nothing here saves or logs where the hiker is. */

type Point = [number, number];

const COUNT = 8;
/** Asked for to fill the row. More than 8: the list can repeat the well-known ones. */
const FILL_LIMIT = 20;
/** For the trails and their lines, then for the older lookup. */
const SEARCH_MS = 4000;
const POPULAR_MS = 2000;
/** Earlier picks still count as nearby within this distance. */
const STILL_NEAR_M = 16_000;

export interface NearbyCard {
  trail: Trail;
  /** Metres to the trailhead. Null without location. */
  awayM: number | null;
}

export interface NearbyPicks {
  title: string;
  cards: NearbyCard[];
  /** Where these were looked up. */
  from: Point | null;
  /** From trail search, so worth keeping when a later look fails. */
  searched: boolean;
  /** Nothing failed, so there is no need to look again soon. */
  complete: boolean;
}

/** Without location. */
export const APEX_PICKS: NearbyPicks = {
  title: 'Popular on Apex',
  cards: CATALOG_TRAILS.slice(0, COUNT).map((trail) => ({ trail, awayM: null })),
  from: null,
  searched: false,
  complete: true,
};

function measured(trail: Trail, from: Point): NearbyCard {
  const start = trail.trailhead ?? trail.path.coordinates[0];
  return { trail, awayM: start ? distanceM(from, [start[0], start[1]]) : null };
}

/** The promise's value, or null when it fails or isn't there by `end`. */
const by = <T>(end: number, promise: Promise<T>): Promise<T | null> =>
  within(Math.max(0, end - Date.now()), promise.catch(() => null));

/** Up to 8 well-known trails, filled up with others. Null when none could be loaded. */
async function searchedPicks(here: Point): Promise<NearbyPicks | null> {
  const end = Date.now() + SEARCH_MS;
  const known = (await by(end, trailsNear(here, { known: true, limit: COUNT }))) ?? [];
  const others = known.length < COUNT ? ((await by(end, trailsNear(here, { limit: FILL_LIMIT }))) ?? []) : [];
  const hits = dedupeHits([...known, ...others]).slice(0, COUNT);
  if (hits.length === 0) return null;

  // It returns only what wasn't on the phone, so every line is read from there.
  await by(end, fetchCatalogTrails(hits.map((hit) => hit.id)));
  const { getTrail } = useTrailCache.getState();
  const cards = hits.flatMap((hit): NearbyCard[] => {
    const trail = getTrail(hit.id);
    return trail && trail.path.coordinates.length > 1 ? [{ trail, awayM: hit.awayM }] : [];
  });
  if (cards.length === 0) return null;
  const wellKnown = new Set(known.map((hit) => hit.id));
  return {
    title: cards.some(({ trail }) => wellKnown.has(trail.id)) ? 'Well-known trails near you' : 'Trails near you',
    cards,
    from: here,
    searched: true,
    complete: cards.length === hits.length && (known.length >= COUNT || others.length > 0),
  };
}

/**
 * Trails near the hiker, within about 6 seconds: from trail search, else the
 * `earlier` picks if those were nearby, else the older lookup, else the
 * bundled trails nearest the hiker. Never empty.
 */
export async function pickNearby(here: Point, earlier: NearbyPicks[]): Promise<NearbyPicks> {
  const found = await searchedPicks(here);
  if (found) return found;

  const kept = earlier.find(({ searched, from }) => searched && from && distanceM(from, here) < STILL_NEAR_M);
  if (kept) return { ...kept, cards: kept.cards.map(({ trail }) => measured(trail, here)), complete: false };

  const popular = (await by(Date.now() + POPULAR_MS, popularNear(here[0], here[1]))) ?? [];
  const cards =
    popular.length > 0
      ? popular.map(({ trail }) => measured(trail, here))
      : CATALOG_TRAILS.map((trail) => measured(trail, here)).sort((a, b) => (a.awayM ?? Infinity) - (b.awayM ?? Infinity));
  return { title: 'Trails near you', cards: cards.slice(0, COUNT), from: here, searched: false, complete: false };
}
