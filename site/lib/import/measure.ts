/**
 * Measures a track the way the Apex app measures a hike it records, so an
 * imported hike and a recorded one can be compared. The constants match
 * lib/hikeStats.ts and lib/altitude.ts in the app; a test keeps them level.
 */
export interface Point {
  lon: number;
  lat: number;
  ele: number | null;
  /** Epoch milliseconds. */
  time: number | null;
}

export type LonLat = [number, number];

export const JITTER_FLOOR_M = 5;
export const CLIMB_STEP_M = 3;
export const ALTITUDE_BLEND = 0.3;
/** Slower than this between two points is standing still. */
const MOVING_MPS = 0.2;
/** A longer silence than this is a pause, whatever the distance. */
const PAUSE_S = 300;
/** A point this far off can't have been walked to: the watch lost itself. */
const JUMP_M = 1000;
const JUMP_MPS = 40;

export function metersBetween(a: { lon: number; lat: number }, b: { lon: number; lat: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface Measured {
  km: number;
  /** Null when the file has no heights: never guessed. */
  gainM: number | null;
  /** 0 when the file has no usable times. */
  movingS: number;
  startedAt: number | null;
  endedAt: number | null;
  /** Points left out because nobody could have got there. */
  jumps: number;
}

/** Segments are the stretches between pauses; the ground between two of them isn't counted. */
export function measure(segments: Point[][], planned = false): Measured {
  let meters = 0;
  let moving = 0;
  let gain = 0;
  let heights = 0;
  let jumps = 0;
  let first: number | null = null;
  let last: number | null = null;
  for (const segment of segments) {
    let kept: Point | null = null;
    let prev: Point | null = null;
    let lost = 0;
    // A new stretch starts at its own height: the climb during the pause wasn't measured.
    let smooth: number | null = null;
    let base: number | null = null;
    for (const p of segment) {
      // A plan has far-apart points on purpose. Three in a row over there means that's where they went.
      if (!planned && prev !== null && lost < 3 && jumped(prev, p)) {
        lost++;
        jumps++;
        continue;
      }
      // The ground between the last good point and a new place isn't counted.
      if (lost === 3) kept = null;
      lost = 0;
      if (kept === null) kept = p;
      else {
        const d = metersBetween(kept, p);
        if (d >= JITTER_FLOOR_M) {
          meters += d;
          kept = p;
        }
      }
      if (p.time !== null) {
        if (first === null || p.time < first) first = p.time;
        if (last === null || p.time > last) last = p.time;
        if (prev !== null && prev.time !== null) {
          const s = (p.time - prev.time) / 1000;
          if (s > 0 && s <= PAUSE_S && metersBetween(prev, p) / s >= MOVING_MPS) moving += s;
        }
      }
      if (p.ele !== null) {
        heights++;
        const now: number = smooth === null ? p.ele : smooth + ALTITUDE_BLEND * (p.ele - smooth);
        smooth = now;
        if (base === null) base = now;
        else if (now - base > CLIMB_STEP_M) {
          gain += now - base;
          base = now;
        } else if (base - now > CLIMB_STEP_M) base = now;
      }
      prev = p;
    }
  }
  // One stamp on every point (some exports do this) says nothing about when.
  const timed = first !== null && last !== null && last - first >= 60_000;
  return {
    km: Math.round(meters / 10) / 100,
    gainM: heights >= 2 ? Math.round(gain) : null,
    movingS: timed ? Math.round(moving) : 0,
    startedAt: timed ? first : null,
    endedAt: timed ? last : null,
    jumps,
  };
}

function jumped(a: Point, b: Point): boolean {
  const m = metersBetween(a, b);
  const s = a.time !== null && b.time !== null ? (b.time - a.time) / 1000 : null;
  return m > JUMP_M && (s === null || s <= 0 || m / s > JUMP_MPS);
}

/** Where it starts and ends, as a first guess for whoever is filling in a route. */
export function shapeOf(points: readonly Point[]): "loop" | "out-and-back" | "point-to-point" {
  const n = points.length;
  if (metersBetween(points[0]!, points[n - 1]!) > 300) return "point-to-point";
  const few = (from: number, to: number, count: number) => Array.from({ length: count }, (_, i) => points[from + Math.floor((i * (to - from - 1)) / (count - 1))]!);
  const half = Math.floor(n / 2);
  const out = few(0, half, Math.min(half, 200));
  const back = few(half, n, Math.min(n - half, 60));
  const near = back.filter((p) => out.some((q) => metersBetween(p, q) < 60)).length;
  return near / back.length > 0.8 ? "out-and-back" : "loop";
}

/**
 * The `max` points that matter most to the line's shape, in order (Douglas and
 * Peucker's rule, ranked once instead of run again for each tolerance).
 */
export function thin(points: readonly { lon: number; lat: number }[], max: number): LonLat[] {
  const n = points.length;
  const out = (i: number): LonLat => [Math.round(points[i]!.lon * 1e5) / 1e5, Math.round(points[i]!.lat * 1e5) / 1e5];
  if (n <= max) return points.map((_, i) => out(i));
  const squeeze = Math.cos((points[0]!.lat * Math.PI) / 180);
  const x = (i: number) => points[i]!.lon * squeeze;
  const y = (i: number) => points[i]!.lat;
  const weight = new Float64Array(n);
  weight[0] = weight[n - 1] = Infinity;
  const todo: [number, number, number][] = [[0, n - 1, Infinity]];
  while (todo.length > 0) {
    const [a, b, cap] = todo.pop()!;
    if (b - a < 2) continue;
    const dx = x(b) - x(a);
    const dy = y(b) - y(a);
    const len = dx * dx + dy * dy;
    let far = a + 1;
    let best = -1;
    for (let i = a + 1; i < b; i++) {
      const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((x(i) - x(a)) * dx + (y(i) - y(a)) * dy) / len));
      const d = Math.hypot(x(i) - x(a) - t * dx, y(i) - y(a) - t * dy);
      if (d > best) {
        best = d;
        far = i;
      }
    }
    // Never above its parent, so taking the heaviest always takes parents first.
    const w = Math.min(best, cap);
    weight[far] = w;
    todo.push([a, far, w], [far, b, w]);
  }
  const keep = Array.from({ length: n }, (_, i) => i).sort((a, b) => weight[b]! - weight[a]! || a - b).slice(0, max);
  return keep.sort((a, b) => a - b).map(out);
}
