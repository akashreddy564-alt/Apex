/**
 * Measuring along a trail's line: how far along a point is, how far off it is,
 * and which way back. Pure, so node tests can run it.
 */
export type LonLat = [number, number];
type Coordinate = readonly number[];

export interface TrailLine {
  points: LonLat[];
  /** Metres from the start to each point. */
  at: number[];
  lengthM: number;
}

export interface LineMatch {
  alongM: number;
  offM: number;
  point: LonLat;
}

const RAD = Math.PI / 180;
const EARTH_M = 6_371_000;

export function metresBetween(a: Coordinate, b: Coordinate): number {
  const dLat = (b[1] - a[1]) * RAD;
  const dLon = (b[0] - a[0]) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function trailLine(coordinates: readonly Coordinate[] | null | undefined): TrailLine | null {
  const points = (coordinates ?? [])
    .filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map((p): LonLat => [p[0], p[1]]);
  if (points.length < 2) return null;
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + metresBetween(points[i - 1], points[i]));
  const lengthM = at[at.length - 1];
  return lengthM > 0 ? { points, at, lengthM } : null;
}

/** The point `m` metres along the line; clamped to its ends. */
export function pointAlong(line: TrailLine, m: number): LonLat {
  if (m <= 0) return line.points[0];
  if (m >= line.lengthM) return line.points[line.points.length - 1];
  let i = 1;
  while (line.at[i] < m) i++;
  const step = line.at[i] - line.at[i - 1];
  const t = step > 0 ? (m - line.at[i - 1]) / step : 0;
  const [a, b] = [line.points[i - 1], line.points[i]];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function onSegment(line: TrailLine, i: number, p: Coordinate): LineMatch {
  const [a, b] = [line.points[i - 1], line.points[i]];
  const k = Math.cos(p[1] * RAD) * RAD * EARTH_M;
  const ax = (a[0] - p[0]) * k;
  const ay = (a[1] - p[1]) * RAD * EARTH_M;
  const dx = (b[0] - a[0]) * k;
  const dy = (b[1] - a[1]) * RAD * EARTH_M;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
  return {
    alongM: line.at[i - 1] + (line.at[i] - line.at[i - 1]) * t,
    offM: Math.hypot(ax + dx * t, ay + dy * t),
    point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
  };
}

/** The closest point anywhere on the line. */
export function nearestOnLine(line: TrailLine, p: Coordinate): LineMatch {
  let best = onSegment(line, 1, p);
  for (let i = 2; i < line.points.length; i++) {
    const next = onSegment(line, i, p);
    if (next.offM < best.offM) best = next;
  }
  return best;
}

/**
 * The closest point near where you last were, so a switchback's other leg, or
 * the walk back past the same spot, doesn't jump you along the trail. Ground
 * you could have covered (`reachM`) costs nothing; past that, each metre along
 * the line costs a quarter of a metre off it.
 */
export function matchNear(line: TrailLine, p: Coordinate, lastM: number, reachM: number, loop = false): LineMatch {
  let best: LineMatch | null = null;
  let bestCost = Infinity;
  for (let i = 1; i < line.points.length; i++) {
    const next = onSegment(line, i, p);
    let jump = Math.abs(next.alongM - lastM);
    if (loop) jump = Math.min(jump, line.lengthM - jump);
    const cost = next.offM + Math.max(0, jump - reachM) * 0.25;
    if (cost < bestCost) {
      best = next;
      bestCost = cost;
    }
  }
  return best!;
}

/** Degrees clockwise from north, from a to b. */
export function bearing(a: Coordinate, b: Coordinate): number {
  const y = Math.sin((b[0] - a[0]) * RAD) * Math.cos(b[1] * RAD);
  const x =
    Math.cos(a[1] * RAD) * Math.sin(b[1] * RAD) - Math.sin(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.cos((b[0] - a[0]) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'] as const;

export function compassWord(degrees: number): (typeof COMPASS)[number] {
  return COMPASS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];
}

/**
 * Metres walked per metre of the mapped line. The line is simplified, so it cuts
 * corners: 5% on Whitney's switchbacks. The elevation profile has the real length.
 */
export function walkedPerMapped(profile: readonly { distance_m: number }[], line: TrailLine): number {
  const walked = profile[profile.length - 1]?.distance_m ?? 0;
  const scale = walked / line.lengthM;
  // Further apart than this, the two aren't describing the same walk.
  return scale > 0.9 && scale < 1.25 ? scale : 1;
}
