/**
 * The solved ridge. One sampled outline for the columns, one for the smooth
 * mountain, same x positions so a single parameter can morph them.
 * The mountain is a monotone cubic through each bar's top center. It passes
 * through those vertices and does not rise above the apex or fall through
 * the baseline.
 */

import type { ColumnFrame } from './ridge.ts';

export const SUMMIT_SAMPLES = 80;
export const SUMMIT_MS = 700;
export const SUMMIT_STROKE = 1.5;

export interface ProfilePoint {
  x: number;
  y: number;
}

interface Knot {
  x: number;
  y: number;
}

function tangents(xs: readonly number[], ys: readonly number[]): number[] {
  const n = xs.length;
  const delta: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    delta.push((ys[i + 1]! - ys[i]!) / (xs[i + 1]! - xs[i]!));
  }
  const slope = new Array<number>(n).fill(0);
  slope[0] = delta[0]!;
  slope[n - 1] = delta[n - 2]!;
  for (let i = 1; i < n - 1; i++) {
    if (delta[i - 1]! * delta[i]! <= 0) slope[i] = 0;
    else slope[i] = (delta[i - 1]! + delta[i]!) / 2;
  }
  // Level run-out: leave the baseline flat, then let the limiter keep the rise monotone.
  slope[0] = 0;
  slope[n - 1] = 0;
  for (let i = 0; i < n - 1; i++) {
    const secant = delta[i]!;
    if (secant === 0) {
      slope[i] = 0;
      slope[i + 1] = 0;
      continue;
    }
    const alpha = slope[i]! / secant;
    const beta = slope[i + 1]! / secant;
    const sum = alpha * alpha + beta * beta;
    if (sum > 9) {
      const scale = 3 / Math.sqrt(sum);
      slope[i] = scale * alpha * secant;
      slope[i + 1] = scale * beta * secant;
    }
  }
  return slope;
}

function hermite(xs: readonly number[], ys: readonly number[], slope: readonly number[], x: number): number {
  let i = 0;
  while (i < xs.length - 2 && x > xs[i + 1]!) i += 1;
  const x0 = xs[i]!;
  const x1 = xs[i + 1]!;
  const span = x1 - x0;
  const t = span === 0 ? 0 : (x - x0) / span;
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return h00 * ys[i]! + h10 * span * slope[i]! + h01 * ys[i + 1]! + h11 * span * slope[i + 1]!;
}

function knots(frames: readonly ColumnFrame[], width: number): Knot[] {
  const first = frames[0]!;
  const last = frames[frames.length - 1]!;
  const base = first.base;
  const rise = Math.max(...frames.map((frame) => base - frame.tip));
  const run = Math.max(first.width, rise * 0.85);
  const left = Math.max(0, Math.min(first.x + first.width / 2 - 1, first.x - run));
  const right = Math.min(width, Math.max(last.x + last.width / 2 + 1, last.x + last.width + run));
  const points: Knot[] = [{ x: left, y: base }];
  for (const frame of frames) points.push({ x: frame.x + frame.width / 2, y: frame.tip });
  points.push({ x: right, y: base });
  return points;
}

function sampleXs(frames: readonly ColumnFrame[], width: number, samples: number): number[] {
  const ends = knots(frames, width);
  const left = ends[0]!.x;
  const right = ends[ends.length - 1]!.x;
  const span = right - left;
  const xs = Array.from({ length: samples }, (_, index) => left + (span * index) / (samples - 1));
  for (const knot of ends) xs.push(knot.x);
  xs.sort((a, b) => a - b);
  const unique: number[] = [];
  for (const x of xs) {
    if (unique.length === 0 || x - unique[unique.length - 1]! > 0.05) unique.push(x);
  }
  return unique;
}

/** The columns as one outline: gaps on the baseline, each cap traced. */
export function columnProfile(frames: readonly ColumnFrame[], width: number, samples = SUMMIT_SAMPLES): ProfilePoint[] {
  if (frames.length === 0) return [];
  const base = frames[0]!.base;
  return sampleXs(frames, width, samples).map((x) => ({ x, y: columnTop(frames, x, base) }));
}

function columnTop(frames: readonly ColumnFrame[], x: number, base: number): number {
  for (const frame of frames) {
    const left = frame.x;
    const right = frame.x + frame.width;
    if (x < left || x > right) continue;
    const mid = left + frame.width / 2;
    const shoulder = frame.tip + frame.cap;
    if (mid === left) return frame.tip;
    if (x <= mid) return shoulder + ((frame.tip - shoulder) * (x - left)) / (mid - left);
    return frame.tip + ((shoulder - frame.tip) * (x - mid)) / (right - mid);
  }
  return base;
}

/** Smooth mountain through each bar top. Same samples as `columnProfile`. */
export function mountainProfile(frames: readonly ColumnFrame[], width: number, samples = SUMMIT_SAMPLES): ProfilePoint[] {
  if (frames.length === 0) return [];
  const base = frames[0]!.base;
  const peak = Math.min(...frames.map((frame) => frame.tip));
  const control = knots(frames, width);
  const xs = control.map((point) => point.x);
  const ys = control.map((point) => point.y);
  const slope = tangents(xs, ys);
  return sampleXs(frames, width, samples).map((x) => {
    const raw = hermite(xs, ys, slope, x);
    return { x, y: Math.min(base, Math.max(peak, raw)) };
  });
}

export function mixProfiles(start: readonly ProfilePoint[], end: readonly ProfilePoint[], t: number): ProfilePoint[] {
  const blend = Math.min(1, Math.max(0, t));
  return start.map((point, index) => {
    const next = end[index] ?? point;
    return { x: point.x, y: point.y + (next.y - point.y) * blend };
  });
}

/** One closed outline. Both profiles share this verb count. */
export function profilePath(points: readonly ProfilePoint[], base: number): string {
  if (points.length === 0) return '';
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const crest = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' ');
  return `${crest} L${last.x.toFixed(2)} ${base.toFixed(2)} L${first.x.toFixed(2)} ${base.toFixed(2)} Z`;
}

/** The apex the flag stands on: the highest bar's top center. */
export function apexPoint(frames: readonly ColumnFrame[]): ProfilePoint | null {
  if (frames.length === 0) return null;
  let best = frames[0]!;
  for (const frame of frames) if (frame.tip < best.tip) best = frame;
  return { x: best.x + best.width / 2, y: best.tip };
}
