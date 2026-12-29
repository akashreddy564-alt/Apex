/**
 * The patch a hike earns: the trail's own elevation profile as a hill, in a
 * color shared by every trail in the same state. Drawn on a 100 x 100 box.
 * Pure, so node tests can run it (no `@/` imports).
 */

/** None is a score color (green, ochre, red) or a medal metal. */
export const PATCH_TONES = ['#33608A', '#7A4A3A', '#6B4A72', '#2C6468', '#4B5A7D', '#80506A', '#4F5B52', '#5A4B7A'] as const;
/** A trail with no place yet. */
export const PATCH_NO_PLACE = '#5E5F58';

/** The last part of "Zion, UT" picks the color, so one state's patches match. */
export function patchTone(region: string | null): string {
  const area = region?.split(',').pop()?.trim().toUpperCase();
  if (!area) return PATCH_NO_PLACE;
  let hash = 7;
  for (const ch of area) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PATCH_TONES[hash % PATCH_TONES.length]!;
}

const LEFT = 14;
const RIGHT = 86;
const FOOT = 74;
const TALLEST = 36;
/** Climb that fills the patch. Flatter trails draw a lower hill. */
const FULL_CLIMB_M = 250;
const SAMPLES = 40;

/** Two peaks, for a trail with no elevation profile. */
export const PLAIN_HILL = 'M8 92L40 44Q44 38 48 44L61 62L67 54Q71 49 75 54L98 92Z';

export function patchHill(profile: readonly { distance_m: number; elevation_m: number }[] | null | undefined): string {
  if (!profile || profile.length < 3) return PLAIN_HILL;
  const start = profile[0]!.distance_m;
  const span = profile[profile.length - 1]!.distance_m - start;
  const heights = profile.map((p) => p.elevation_m);
  const low = Math.min(...heights);
  const climb = Math.max(...heights) - low;
  if (!(span > 0) || !(climb > 0)) return PLAIN_HILL;
  const tall = TALLEST * Math.min(1, Math.max(0.4, climb / FULL_CLIMB_M));
  const count = Math.min(SAMPLES, profile.length);
  const line = Array.from({ length: count }, (_, i) => {
    const p = profile[Math.round((i * (profile.length - 1)) / (count - 1))]!;
    const x = LEFT + ((p.distance_m - start) / span) * (RIGHT - LEFT);
    const y = FOOT - ((p.elevation_m - low) / climb) * tall;
    return `L${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  return `M${LEFT - 2} 92${line.join('')}L${RIGHT + 2} 92Z`;
}
