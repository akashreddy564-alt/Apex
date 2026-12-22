/**
 * What the after-hike poster says. Only your own measured numbers: a hike
 * with no climb leads with distance, then time. Pure, so it runs under node
 * tests (no `@/` imports).
 */

const FEET_PER_METRE = 3.28084;
const KM_PER_MILE = 1.609344;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export interface ShareLog {
  created_at: string;
  duration_seconds?: number | null;
  distance_km?: number | null;
  elevation_gain_m?: number | null;
  date_unknown?: boolean;
  recorded_path?: { coordinates: number[][] } | null;
}

export interface ShareTrail {
  name: string;
  region?: string | null;
  elevation_profile?: { distance_m: number; elevation_m: number }[] | null;
}

export interface PosterStat {
  label: string;
  value: string;
  /** Streak shows in green. */
  tone?: 'streak';
}

export interface PosterFacts {
  title: string;
  /** `DEC 20 · ZION, UT`, or null with neither a day nor a place. */
  eyebrow: string | null;
  hero: { value: string; label: string };
  /** Follows the hero label: `climbed, more than the Eiffel Tower`. */
  tagline: string | null;
  stats: PosterStat[];
}

/** Your ranking on the poster: a score like 7.17, or the word until the group has three hikes. */
export interface PosterScore {
  bucket: 'loved' | 'fine' | 'disliked';
  value: string | null;
  label: string;
}

/** Heights in metres, smallest first. Climbs below the first get no line. */
const LANDMARKS: [number, string][] = [
  [93, 'the Statue of Liberty'],
  [138, 'the Great Pyramid'],
  [169, 'the Washington Monument'],
  [330, 'the Eiffel Tower'],
  [443, 'the Empire State Building'],
  [828, 'the Burj Khalifa'],
];

const group = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const positive = (value: number | null | undefined): number | null =>
  value != null && Number.isFinite(value) && value > 0 ? value : null;

/** `more than the Eiffel Tower`, read after "climbed,". Twice the tallest becomes a count. */
export function climbComparison(climbM: number): string | null {
  const [burj, burjName] = LANDMARKS[LANDMARKS.length - 1]!;
  if (climbM >= burj * 2) return `${Math.floor(climbM / burj)} times ${burjName}, stacked`;
  let pick: string | null = null;
  for (const [height, name] of LANDMARKS) if (climbM >= height) pick = name;
  return pick ? `more than ${pick}` : null;
}

export function formatPosterDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function posterDay(iso: string): string | null {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  return `${MONTHS[at.getMonth()]} ${at.getDate()}`;
}

export function posterFacts(log: ShareLog, trail: ShareTrail, streakWeeks: number): PosterFacts {
  const climb = positive(log.elevation_gain_m);
  const km = positive(log.distance_km);
  const seconds = positive(log.duration_seconds);

  const distance = km != null ? `${(km / KM_PER_MILE).toFixed(1)} mi` : null;
  const time = seconds != null ? formatPosterDuration(seconds) : null;

  let hero: PosterFacts['hero'];
  let tagline: string | null = null;
  const stats: PosterStat[] = [];
  if (climb != null) {
    hero = { value: `${group(climb * FEET_PER_METRE)} FT`, label: 'climbed' };
    tagline = climbComparison(climb);
    if (distance) stats.push({ label: 'DISTANCE', value: distance });
    if (time) stats.push({ label: 'TIME', value: time });
  } else if (distance) {
    hero = { value: distance.toUpperCase(), label: 'hiked' };
    if (time) stats.push({ label: 'TIME', value: time });
  } else if (time) {
    hero = { value: time.toUpperCase(), label: 'on the trail' };
  } else {
    hero = { value: 'SUMMITED', label: '' };
  }
  if (streakWeeks >= 2) stats.push({ label: 'STREAK', value: `${streakWeeks} weeks`, tone: 'streak' });

  const day = log.date_unknown ? null : posterDay(log.created_at);
  const place = trail.region?.trim() ? trail.region.trim().toUpperCase() : null;
  const eyebrow = [day, place].filter(Boolean).join(' · ') || null;

  return { title: trail.name.trim().toUpperCase(), eyebrow, hero, tagline, stats };
}

/**
 * The hike's elevation as `count` heights from 0 (lowest) to 1 (highest),
 * evenly along the way. From the phone's own recording when it has heights,
 * else the trail's profile, which only sets the ridge's shape. Null when
 * neither has a real rise.
 */
export function ridgeHeights(log: ShareLog, trail: ShareTrail, count = 48): number[] | null {
  const recorded = log.recorded_path?.coordinates ?? [];
  let samples: number[] = [];
  if (recorded.length >= 2 && recorded.every((p) => typeof p[2] === 'number' && Number.isFinite(p[2]))) {
    samples = recorded.map((p) => p[2]!);
  } else if ((trail.elevation_profile?.length ?? 0) >= 2) {
    samples = trail.elevation_profile!.map((s) => s.elevation_m).filter(Number.isFinite);
  }
  if (samples.length < 2) return null;
  const lo = Math.min(...samples);
  const hi = Math.max(...samples);
  if (hi - lo < 3) return null;
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i / (count - 1)) * (samples.length - 1);
    const a = Math.floor(t);
    const b = Math.min(samples.length - 1, a + 1);
    const v = samples[a]! + (samples[b]! - samples[a]!) * (t - a);
    out.push((v - lo) / (hi - lo));
  }
  // A light smooth so GPS steps read as a ridge, not a saw.
  return out.map((v, i) => {
    const prev = out[Math.max(0, i - 1)]!;
    const next = out[Math.min(out.length - 1, i + 1)]!;
    return (prev + v * 2 + next) / 4;
  });
}

/** A gentle climb to a peak two-thirds along, when the hike has no heights. */
export function fallbackRidge(count = 48): number[] {
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const rise = t < 0.68 ? Math.sin((t / 0.68) * (Math.PI / 2)) : 1 - ((t - 0.68) / 0.32) * 0.18;
    return rise * (0.92 + 0.08 * Math.sin(t * 19));
  });
}
