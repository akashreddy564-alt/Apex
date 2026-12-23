import { CATALOG_TRAILS } from '@/lib/catalog';
import { fetchCatalogTrails, popularNear } from '@/lib/catalogRemote';
import { distanceM } from '@/lib/catalogRoute';
import { trailsNear } from '@/lib/trailSearch';
import { dedupeHits, MAX_RADIUS_M, type TrailHit } from '@/lib/trailSearchRules';
import { within } from '@/lib/within';
import { useTrailCache } from '@/stores/trailCache';
import type { Trail } from '@/types/trail';

/** Picks the trails for Home's nearby row. Nothing here saves or logs where the hiker is. */

type Point = [number, number];

const WELL_KNOWN = 'Well-known trails near you';

const COUNT = 8;
/** Asked for to fill the row. More than 8: the list can repeat the well-known ones. */
const FILL_LIMIT = 20;
/** For the two lists, then everything. */
const SEARCH_MS = 4000;
const ALL_MS = 6000;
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
  /** What trail search gave: the whole row, part of it because something failed, or nothing. */
  searched: 'all' | 'some' | null;
  /** Nothing failed, so there is no need to look again soon. */
  complete: boolean;
}

/** Without location. */
export const APEX_PICKS: NearbyPicks = {
  title: 'Popular on Apex',
  cards: CATALOG_TRAILS.slice(0, COUNT).map((trail) => ({ trail, awayM: null })),
  from: null,
  searched: null,
  complete: true,
};

function measured(trail: Trail, from: Point): NearbyCard {
  const start = trail.trailhead ?? trail.path.coordinates[0];
  return { trail, awayM: start ? distanceM(from, [start[0], start[1]]) : null };
}

/** The promise's value, or null when it fails or isn't there by `end`. */
const by = <T>(end: number, promise: Promise<T>): Promise<T | null> =>
  within(Math.max(0, end - Date.now()), promise.catch(() => null));

/** The hits whose lines are on the phone, or get there by `end`. Fetching returns only the missing ones, so all are read from there. */
async function withLines(hits: TrailHit[], end: number): Promise<NearbyCard[]> {
  if (hits.length === 0) return [];
  await by(end, fetchCatalogTrails(hits.map((hit) => hit.id)));
  const { getTrail } = useTrailCache.getState();
  return hits.flatMap((hit): NearbyCard[] => {
    const trail = getTrail(hit.id);
    return trail && trail.path.coordinates.length > 1 ? [{ trail, awayM: hit.awayM }] : [];
  });
}

/**
 * Trails near the hiker, within about 6 seconds: up to 8 well-known ones,
 * filled up with others. When a lookup fails, the `earlier` picks stay if they
 * were nearby; else the older lookup, the bundled trails within 60 miles, or
 * all the bundled ones answer. Never empty.
 */
export async function pickNearby(here: Point, earlier: NearbyPicks[]): Promise<NearbyPicks> {
  const start = Date.now();
  // Side by side, so a slow first list doesn't use up the second one's time.
  const knownAnswer = by(start + SEARCH_MS, trailsNear(here, { known: true, limit: COUNT }));
  const othersAnswer = by(start + SEARCH_MS, trailsNear(here, { limit: FILL_LIMIT }));
  const known = await knownAnswer;
  const wellKnown = known?.hits ?? [];
  // A full row of well-known trails doesn't wait for the others.
  const others = wellKnown.length < COUNT ? await othersAnswer : null;
  const knownOk = known?.state === 'ok';
  const listsOk = knownOk && (wellKnown.length >= COUNT || others?.state === 'ok');
  const hits = dedupeHits([...wellKnown, ...(others?.hits ?? [])]).slice(0, COUNT);

  const cards = await withLines(hits, start + ALL_MS);
  const complete = listsOk && cards.length === hits.length;
  const ids = new Set(wellKnown.map((hit) => hit.id));
  const found: NearbyPicks | null = cards.length === 0 ? null : {
    title: cards.some(({ trail }) => ids.has(trail.id)) ? WELL_KNOWN : 'Trails near you',
    cards,
    from: here,
    searched: complete ? 'all' : 'some',
    complete,
  };
  if (found && complete) return found;

  const noTrails = listsOk && hits.length === 0;
  if (!noTrails) {
    const nearby = earlier.filter(({ searched, from }) => searched && from && distanceM(from, here) < STILL_NEAR_M);
    // A whole row, or a part of one that has well-known trails.
    const good = nearby.find(({ searched, title }) => searched === 'all' || title === WELL_KNOWN);
    const better = good && (!found || !knownOk || good.cards.length > found.cards.length);
    const kept = better ? good : found ? null : nearby[0];
    if (kept) return { ...kept, cards: kept.cards.map(({ trail }) => measured(trail, here)), complete: false };
    if (found) return found;
  }

  const popular = await by(start + ALL_MS, popularNear(here[0], here[1]));
  // These rows leave out what a rating needs, so take the whole trails when they come in time.
  if (popular?.length) await by(start + ALL_MS, fetchCatalogTrails(popular.map(({ trail }) => trail.id)));
  const { getTrail } = useTrailCache.getState();
  const rest = { from: here, searched: null, complete: noTrails && popular !== null };
  const near = popular?.length
    ? popular.map(({ trail }) => measured(getTrail(trail.id) ?? trail, here))
    : CATALOG_TRAILS.map((trail) => measured(trail, here))
        .filter(({ awayM }) => awayM !== null && awayM <= MAX_RADIUS_M)
        .sort((a, b) => a.awayM! - b.awayM!);
  return near.length > 0 ? { ...rest, title: 'Trails near you', cards: near.slice(0, COUNT) } : { ...APEX_PICKS, ...rest };
}
