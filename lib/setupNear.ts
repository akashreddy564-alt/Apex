import * as Location from 'expo-location';

import { CATALOG_TRAILS } from '@/lib/catalog';
import { fetchCatalogTrails, knownPosition } from '@/lib/catalogRemote';
import type { DistanceBand, Interest } from '@/lib/onboarding';
import { bandKm, featuresOf, pickSetupTrails, SETUP_COUNT, type SetupCandidate, type SetupFeature } from '@/lib/setupTrails';
import { trailsNear } from '@/lib/trailSearch';
import { dedupeHits, type TrailHit } from '@/lib/trailSearchRules';
import { planTrail } from '@/lib/trailPlan';
import { within } from '@/lib/within';
import { useTrailCache } from '@/stores/trailCache';
import type { Trail } from '@/types/trail';

/** Finds the trails setup shows. Nothing here saves or logs where the hiker is. */

const POSITION_MS = 4000;
const TOTAL_MS = 10_000;
/** Trails asked for per thing. Enough to survive the ones without a length we trust. */
const PER_LOOK = 10;
/** 25 miles. By length, every trail within 60 can take the server too long the first time; the well-known ones don't. */
const CLOSE_M = 40_000;

export interface SetupTrail {
  trail: Trail;
  /** What it has that was asked for. */
  feature: SetupFeature | null;
  /** Metres to the trailhead; null for the bundled ones. */
  awayM: number | null;
}

export interface SetupFind {
  /** `fits`: near, with what was asked for. `near`: just near. `popular`: bundled, from anywhere. */
  kind: 'fits' | 'near' | 'popular';
  /** Location is allowed, so `popular` means the look came back empty, not that it wasn't allowed. */
  allowed?: boolean;
  trails: SetupTrail[];
}

/** Without a location, or when nothing came back: trails already on the phone, best match for the length first. */
export function popularFind(band: DistanceBand | null): SetupFind {
  const { min, max } = bandKm(band);
  const fits = (trail: Trail) => {
    const km = planTrail(trail)?.distanceKm;
    return km != null && km >= min && km <= max;
  };
  const ordered = [...CATALOG_TRAILS.filter(fits), ...CATALOG_TRAILS.filter((trail) => !fits(trail))];
  return { kind: 'popular', trails: ordered.slice(0, SETUP_COUNT).map((trail) => ({ trail, feature: null, awayM: null })) };
}

type Look = { feature: SetupFeature | null; hits: TrailHit[] };

/** Three trails for these answers, within about 10 seconds. Always gives some. */
export async function findSetupTrails(interests: readonly Interest[], band: DistanceBand | null): Promise<SetupFind> {
  const end = Date.now() + TOTAL_MS;
  const by = <T>(promise: Promise<T>) => within(Math.max(0, end - Date.now()), promise.catch(() => null));

  const here = await within(POSITION_MS, knownPosition());
  if (!here) {
    const permission = await within(1000, Location.getForegroundPermissionsAsync().catch(() => null));
    return { ...popularFind(band), allowed: permission?.granted ?? false };
  }

  const features = featuresOf(interests);
  const { min, max } = bandKm(band);
  const lengthM = { min: min * 1000, ...(Number.isFinite(max) ? { max: max * 1000 } : {}) };
  const look = async (feature: SetupFeature | null, sized: boolean, known = false): Promise<Look> => {
    const filters = { ...(feature ? { feature } : {}), ...(sized && band ? { lengthM } : {}) };
    const answer = await by(trailsNear(here, { limit: PER_LOOK, known, filters, ...(sized && !known ? { radiusM: CLOSE_M } : {}) }));
    return { feature, hits: answer?.hits ?? [] };
  };

  const looks: Look[] = [];
  const choose = async (more: Promise<Look>[]) => {
    looks.push(...(await Promise.all(more)));
    const unique = dedupeHits(looks.flatMap(({ hits }) => hits));
    await by(fetchCatalogTrails(unique.map((hit) => hit.id)));
    const { getTrail } = useTrailCache.getState();
    const candidates = looks.flatMap(({ feature, hits }) =>
      hits.flatMap((hit): SetupCandidate[] => {
        const trail = unique.some((kept) => kept.id === hit.id) ? getTrail(hit.id) : undefined;
        const plan = trail && planTrail(trail);
        // No length or rating we trust: not one to show first.
        if (!plan?.rating || hit.awayM === null) return [];
        return [{ id: hit.id, name: hit.name, feature, km: plan.distanceKm, awayM: hit.awayM, wellKnown: hit.wellKnown }];
      }),
    );
    return pickSetupTrails(candidates, features, band);
  };

  let choice = await choose((features.length > 0 ? features : [null]).flatMap((feature) => [look(feature, true, true), look(feature, true)]));
  if (choice.picks.length < SETUP_COUNT && Date.now() < end) {
    choice = await choose([...features.map((feature) => look(feature, false)), look(null, false)]);
  }
  if (choice.picks.length === 0) return { ...popularFind(band), allowed: true };
  const { getTrail } = useTrailCache.getState();
  return {
    kind: choice.fits ? 'fits' : 'near',
    trails: choice.picks.map(({ id, feature, awayM }) => ({ trail: getTrail(id)!, feature, awayM })),
  };
}
