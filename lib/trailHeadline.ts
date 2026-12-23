/**
 * The numbers at the top of a trail page, and where they came from: the trail's
 * own when they can be trusted, else what 5+ hikers typically recorded, else
 * your own hike. Your hike never replaces the trail's own, so a short walk on a
 * hard trail doesn't make it look easy. Pure, so node tests can run it.
 */
import { climbRateFtPerMile, difficultyRating, type DifficultyRating } from './trailDifficulty.ts';
import { isParkNetwork, isPartLoop, planTrail, type HikeMode, type PlannableTrail, type TrailPlan } from './trailPlan.ts';

/** Feet of climb per mile, there and back, past which an easy label undersells a trail. */
const STEEP_FT_PER_MILE = 300;

export interface TrailHeadline {
  source: 'trail' | 'hikers' | 'yours' | 'none';
  mode: HikeMode | null;
  distanceKm: number | null;
  gainM: number | null;
  seconds: number | null;
  rating: DifficultyRating | null;
  profile: TrailPlan['profile'];
  shape: TrailPlan['shape'];
  steep: boolean;
  note: string | null;
}

interface Recorded {
  distanceKm: number | null;
  gainM: number | null;
  seconds: number | null;
}

function planNote(trail: PlannableTrail, plan: TrailPlan): string | null {
  if (plan.mode === 'round') return 'To the far end and back the same way.';
  if (plan.mode === 'oneway') {
    return planTrail(trail)?.mode === 'oneway'
      ? 'End to end, starting from the lower end. Most people hike only part of a trail this long.'
      : 'Starting from the lower end. The climb is different the other way.';
  }
  if (plan.shape === 'loop') return 'The full loop.';
  return plan.shape === 'out-and-back' ? 'The whole hike, there and back.' : null;
}

export function trailHeadline(
  trail: PlannableTrail,
  mode: HikeMode | undefined,
  hikers: (Recorded & { hikers: number }) | null,
  yours: Recorded | null,
): TrailHeadline {
  const plan = planTrail(trail, mode);
  if (plan) {
    const rate = climbRateFtPerMile(plan.distanceKm, plan.gainM) ?? 0;
    const limit = plan.mode === 'oneway' ? STEEP_FT_PER_MILE * 2 : STEEP_FT_PER_MILE;
    return {
      ...plan,
      source: 'trail',
      steep: plan.rating !== null && plan.rating.level <= 1 && rate >= limit,
      note: planNote(trail, plan),
    };
  }
  const park = isParkNetwork(trail);
  // One path of a park, or part of a loop, would draw the wrong hike.
  const base = { mode: null, profile: park || isPartLoop(trail) ? [] : trail.elevation_profile, shape: trail.shape ?? null, steep: false };
  const from = (source: 'hikers' | 'yours', r: Recorded, note: string): TrailHeadline => ({
    ...base,
    source,
    distanceKm: r.distanceKm,
    gainM: r.gainM,
    seconds: r.seconds,
    rating: difficultyRating(r.distanceKm, r.gainM),
    note,
  });
  if (hikers?.distanceKm != null) return from('hikers', hikers, `What ${hikers.hikers} Apex hikers typically recorded here.`);
  if (yours?.distanceKm != null) return from('yours', yours, 'From your last hike here.');
  return {
    ...base,
    source: 'none',
    distanceKm: null,
    gainM: null,
    seconds: null,
    rating: null,
    note: park
      ? 'This park has several paths, so there’s no single length to rate. Log your hike to see how yours rates.'
      : isPartLoop(trail)
        ? 'Only part of this loop is mapped, so its full length isn’t known. Log your hike to see how it rates.'
        : 'We don’t have a length we trust for this trail. Log your hike to see how it rates.',
  };
}
