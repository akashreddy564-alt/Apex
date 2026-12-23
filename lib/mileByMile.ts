/** Climb and descent for each stretch of a trail, from its height profile. Pure. */
interface Sample {
  distance_m: number;
  elevation_m: number;
}

export interface Stretch {
  /** Miles from the start to the end of this stretch. */
  toMi: number;
  lengthMi: number;
  gainFt: number;
  lossFt: number;
  /** Height at the end of the stretch. */
  endFt: number;
}

const MILE_M = 1609.344;
const FT = 3.28084;
const SIZES = [1, 2, 5, 10, 25, 50, 100, 250];
const MAX_ROWS = 14;
/** Fewer samples than this in a stretch, and its climb is a guess. */
const MIN_SAMPLES = 2;

const tens = (ft: number) => Math.round(ft / 10) * 10;

/** Miles per row, so a long trail stays readable and its profile has enough heights in each row. */
export function stretchMiles(profile: readonly Sample[]): number | null {
  if (profile.length < 4) return null;
  const miles = (profile[profile.length - 1].distance_m - profile[0].distance_m) / MILE_M;
  if (miles < 2) return null;
  const perMile = (profile.length - 1) / miles;
  return SIZES.find((size) => miles / size <= MAX_ROWS && perMile * size >= MIN_SAMPLES) ?? null;
}

export function mileByMile(profile: readonly Sample[]): Stretch[] {
  const size = stretchMiles(profile);
  if (size === null) return [];
  const startM = profile[0].distance_m;
  const total = profile[profile.length - 1].distance_m - startM;
  const heightAt = (m: number): number => {
    const target = startM + m;
    let i = 1;
    while (i < profile.length - 1 && profile[i].distance_m < target) i++;
    const [a, b] = [profile[i - 1], profile[i]];
    const span = b.distance_m - a.distance_m;
    return span > 0 ? a.elevation_m + ((b.elevation_m - a.elevation_m) * (target - a.distance_m)) / span : b.elevation_m;
  };
  const rows: Stretch[] = [];
  const step = size * MILE_M;
  for (let from = 0; from < total - 1; from += step) {
    let to = Math.min(from + step, total);
    // A stub under a tenth of a stretch joins the row before it.
    if (total - to < step * 0.1) to = total;
    const inside = profile.filter((p) => p.distance_m - startM > from && p.distance_m - startM < to).map((p) => p.elevation_m);
    const heights = [heightAt(from), ...inside, heightAt(to)];
    let gain = 0;
    let loss = 0;
    for (let i = 1; i < heights.length; i++) {
      const rise = heights[i] - heights[i - 1];
      if (rise > 0) gain += rise;
      else loss -= rise;
    }
    rows.push({
      toMi: to / MILE_M,
      lengthMi: (to - from) / MILE_M,
      gainFt: tens(gain * FT),
      lossFt: tens(loss * FT),
      endFt: Math.round(heights[heights.length - 1] * FT),
    });
    if (to === total) break;
  }
  return rows;
}

/** The steepest full stretch, or null when none climbs enough to call hard. */
export function hardestStretch(rows: readonly Stretch[]): Stretch | null {
  const full = Math.max(0, ...rows.map((r) => r.lengthMi)) * 0.9;
  const best = rows.filter((r) => r.lengthMi >= full).reduce<Stretch | null>((a, b) => (!a || b.gainFt > a.gainFt ? b : a), null);
  return best && best.gainFt / best.lengthMi >= 200 ? best : null;
}

/** "3" for a whole mile, "10.6" for the last bit. */
export function mileLabel(mi: number): string {
  return Math.abs(mi - Math.round(mi)) < 0.05 ? String(Math.round(mi)) : mi.toFixed(1);
}
