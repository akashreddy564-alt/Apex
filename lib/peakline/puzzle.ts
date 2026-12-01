/**
 * Peak Line. The day's ridgeline is hidden. A reading is six elevations.
 * Each station comes back higher, lower, or on. The screen calls on Right. The secret is
 * one summit with a real climb and a real descent, so the answer is a ridge
 * and not a random string of heights.
 */

import { puzzleNumber } from '../daily/date.ts';
import { rngFor } from '../daily/random.ts';

export const STATIONS = 6;
export const MIN_ELEV = 1;
export const MAX_ELEV = 12;

export type Reading = 'higher' | 'lower' | 'on';

export interface PeakPuzzle {
  date: string;
  number: number;
  /** Hidden elevations, low to high along the ridge, one interior summit. */
  line: number[];
}

export function isSingleSummit(heights: readonly number[]): boolean {
  if (heights.length !== STATIONS) return false;
  let peak = 0;
  for (let i = 1; i < heights.length; i++) if (heights[i]! > heights[peak]!) peak = i;
  if (peak <= 0 || peak >= heights.length - 1) return false;
  for (let i = 1; i <= peak; i++) if (heights[i]! <= heights[i - 1]!) return false;
  for (let i = peak + 1; i < heights.length; i++) if (heights[i]! >= heights[i - 1]!) return false;
  return heights.every((height) => height >= MIN_ELEV && height <= MAX_ELEV);
}

export function feedback(truth: readonly number[], guess: readonly number[]): Reading[] {
  return truth.map((height, index) => {
    const shown = guess[index] ?? MIN_ELEV;
    if (shown < height) return 'higher';
    if (shown > height) return 'lower';
    return 'on';
  });
}

/**
 * Binary search per station, using only the readings. Returns how many
 * readings it took, or -1 if the bounds ever contradict.
 */
export function solvePeakLine(truth: readonly number[]): number {
  const lo = truth.map(() => MIN_ELEV);
  const hi = truth.map(() => MAX_ELEV);
  for (let reads = 1; reads <= 12; reads++) {
    const guess = lo.map((low, index) => Math.floor((low + hi[index]!) / 2));
    const readings = feedback(truth, guess);
    if (readings.every((reading) => reading === 'on')) return reads;
    readings.forEach((reading, index) => {
      if (reading === 'higher') lo[index] = guess[index]! + 1;
      else if (reading === 'lower') hi[index] = guess[index]! - 1;
      else {
        lo[index] = truth[index]!;
        hi[index] = truth[index]!;
      }
    });
    if (lo.some((low, index) => low > hi[index]!)) return -1;
  }
  return -1;
}

function buildLine(rng: () => number): number[] | null {
  const peak = 2 + Math.floor(rng() * 2);
  const heights: number[] = [];
  let height = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < STATIONS; i++) {
    if (i === 0) heights.push(height);
    else if (i <= peak) {
      height += 1 + Math.floor(rng() * 3);
      heights.push(height);
    } else {
      height -= 1 + Math.floor(rng() * 3);
      heights.push(height);
    }
  }
  return isSingleSummit(heights) ? heights : null;
}

export function buildPeakLine(date: string): PeakPuzzle {
  const rng = rngFor(date, 'peakline');
  for (let attempt = 0; attempt < 40; attempt++) {
    const line = buildLine(rng);
    if (line) return { date, number: puzzleNumber(date), line };
  }
  return { date, number: puzzleNumber(date), line: [3, 5, 8, 11, 7, 4] };
}

const cache = new Map<string, PeakPuzzle>();

export function peakLineFor(date: string): PeakPuzzle {
  const hit = cache.get(date);
  if (hit) return hit;
  const puzzle = buildPeakLine(date);
  cache.set(date, puzzle);
  return puzzle;
}

export function sharePeakLine(date: string, reads: number, streak: number): string {
  const peaks = '⛰️'.repeat(Math.max(1, Math.min(reads, 8)));
  const fire = streak > 0 ? `🔥 ${streak}-day streak` : '🔥 day 1';
  return [`Peak Line #${puzzleNumber(date)}`, peaks, fire].join('\n');
}
