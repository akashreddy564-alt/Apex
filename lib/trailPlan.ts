/**
 * What a trail's numbers mean as a hike. The catalog mixes three kinds:
 * whole hikes (curated trails, loops, hikers' own trails), one-way mapped lines
 * (most of it), and parks, where only one of many paths was measured. Every
 * screen reads a trail's length, climb, time and rating from here, so a one-way
 * line is never passed off as the whole hike. Pure, so node tests can run it.
 */
import { difficultyRating, type DifficultyRating } from './trailDifficulty.ts';

const KM_PER_MILE = 1.609344;
/** Past this one way, there and back is more than a day hike. */
const LONG_LINE_KM = 15 * KM_PER_MILE;
/** nps.gov/shen "How to Determine Hiking Difficulty": average mph, by level. */
const PACE_MPH = [1.5, 1.4, 1.3, 1.2, 1.2] as const;

export type HikeMode = 'round' | 'oneway';
type Shape = 'loop' | 'out-and-back' | 'point-to-point';
type Sample = { distance_m: number; elevation_m: number };

export interface PlannableTrail {
  name?: string;
  path?: { coordinates: readonly (readonly number[])[] } | null;
  source?: 'catalog' | 'user';
  osm_ref?: string | null;
  shape?: Shape | null;
  distance_km: number | null;
  elevation_gain_m: number | null;
  elevation_profile: Sample[];
}

export interface TrailPlan {
  /** Null when the numbers are already the whole hike, so there is nothing to switch. */
  mode: HikeMode | null;
  distanceKm: number;
  gainM: number | null;
  profile: Sample[];
  shape: Shape | null;
  /** Walking time at the Park Service's average pace; no breaks. */
  seconds: number | null;
  rating: DifficultyRating | null;
}

/** A park entry: many paths, of which only one was measured. */
export function isParkNetwork(trail: Pick<PlannableTrail, 'source' | 'osm_ref'>): boolean {
  return trail.source !== 'user' && (trail.osm_ref ?? '').startsWith('park/');
}

/** Metres between a line's two ends; close enough at trail scale. */
function gapM(path: PlannableTrail['path']): number | null {
  const points = path?.coordinates ?? [];
  if (points.length < 2) return null;
  const [a, b] = [points[0], points[points.length - 1]];
  const rad = Math.PI / 180;
  return 6_371_000 * rad * Math.hypot(b[1] - a[1], (b[0] - a[0]) * Math.cos(a[1] * rad));
}

function riseM(profile: Sample[]): number | null {
  return profile.length >= 2 ? profile[profile.length - 1].elevation_m - profile[0].elevation_m : null;
}

const isNamedLoop = (trail: PlannableTrail) => /\bloop\b/i.test(trail.name ?? '');

/**
 * A mapped line that ends about where it began, at about the same height. The
 * catalog leaves many loops unmarked, and doubling one would be plain wrong. The
 * height check keeps out steep switchbacks, whose ends are close on a map.
 */
function closesUp(trail: PlannableTrail): boolean {
  const gap = gapM(trail.path);
  const rise = riseM(trail.elevation_profile);
  if (gap == null || rise == null || trail.distance_km == null) return false;
  return (
    gap < trail.distance_km * 1000 * (isNamedLoop(trail) ? 0.2 : 0.1) &&
    Math.abs(rise) <= Math.max(15, 0.25 * (trail.elevation_gain_m ?? 0))
  );
}

/** Called a loop, but the mapped line leaves part of it out. */
export function isPartLoop(trail: PlannableTrail): boolean {
  return trail.source !== 'user' && !trail.shape && isNamedLoop(trail) && !closesUp(trail);
}

function kindOf(trail: PlannableTrail): 'whole' | 'loop' | 'line' | 'unknown' {
  if (trail.source === 'user') return 'whole';
  if (isParkNetwork(trail)) return 'unknown';
  if (trail.shape === 'loop' || trail.shape === 'out-and-back') return 'whole';
  if (trail.osm_ref && closesUp(trail)) return 'loop';
  if (isPartLoop(trail)) return 'unknown';
  // Only a line we know was mapped end to end can be doubled.
  return trail.osm_ref ? 'line' : 'unknown';
}

export function defaultMode(trail: PlannableTrail): HikeMode {
  return (trail.distance_km ?? 0) > LONG_LINE_KM ? 'oneway' : 'round';
}

export function paceSeconds(distanceKm: number, level: DifficultyRating['level']): number {
  return Math.round((distanceKm / KM_PER_MILE / PACE_MPH[level]) * 3600);
}

function plan(
  mode: HikeMode | null,
  distanceKm: number,
  gainM: number | null,
  profile: Sample[],
  shape: Shape | null,
): TrailPlan {
  const rating = difficultyRating(distanceKm, gainM);
  return { mode, distanceKm, gainM, profile, shape, rating, seconds: rating ? paceSeconds(distanceKm, rating.level) : null };
}

/** Out along the line, then back the same way. */
function mirrored(profile: Sample[]): Sample[] {
  if (profile.length < 2) return profile;
  const end = profile[profile.length - 1].distance_m;
  const back = profile
    .slice(0, -1)
    .reverse()
    .map((p) => ({ distance_m: 2 * end - p.distance_m, elevation_m: p.elevation_m }));
  return [...profile, ...back];
}

/** The trail as a hike, or null when its numbers can't be trusted. */
export function planTrail(trail: PlannableTrail, mode: HikeMode = defaultMode(trail)): TrailPlan | null {
  const km = trail.distance_km;
  const kind = kindOf(trail);
  if (kind === 'unknown' || km == null || !(km > 0)) return null;
  const profile = trail.elevation_profile;
  const measured = trail.elevation_gain_m;
  if (kind === 'whole') return plan(null, km, measured, profile, trail.shape ?? null);
  if (kind === 'loop') return plan(null, km, measured, profile, 'loop');

  // The line runs from its lower end, so its end-to-end rise is a floor on the climb.
  const rise = riseM(profile);
  const up = measured == null ? null : Math.max(measured, rise ?? 0);
  if (mode === 'oneway') return plan(mode, km, up, profile, 'point-to-point');
  // Every dip on the way in is a climb on the way back.
  const both = up == null || rise == null ? null : up + Math.max(0, up - rise);
  return plan(mode, km * 2, both, mirrored(profile), 'out-and-back');
}

/** "4h 15m", to the quarter hour: it's an estimate. Under an hour, to five minutes; past ten, to the hour. */
export function timeLabel(seconds: number): string {
  if (seconds >= 10 * 3600) return `${Math.round(seconds / 3600)}h`;
  const step = seconds < 3600 ? 5 : 15;
  const total = Math.max(5, Math.round(seconds / 60 / step) * step);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export interface TrailNumbers {
  distanceKm: number | null;
  gainM: number | null;
  rating: DifficultyRating | null;
  /** From your own hike, because the trail's can't be trusted. */
  own: boolean;
}

/**
 * Length, climb and rating for lists, always from one source: the trail's own,
 * else your hike there. A short walk's miles beside the whole trail's rating
 * would read as a wrong rating.
 */
export function trailNumbers(
  trail: PlannableTrail,
  yours: { distanceKm: number | null; elevationGainM: number | null } | null | undefined,
): TrailNumbers | null {
  const whole = planTrail(trail);
  if (whole) return { distanceKm: whole.distanceKm, gainM: whole.gainM, rating: whole.rating, own: false };
  if (!yours) return null;
  const { distanceKm, elevationGainM: gainM } = yours;
  return { distanceKm, gainM, rating: difficultyRating(distanceKm, gainM), own: true };
}
