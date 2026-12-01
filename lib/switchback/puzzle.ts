/**
 * Switchback. A day's elevation profile with three spans cut out. Each span
 * is a run of climb and descent steps. The tray holds those runs plus one
 * that fits nowhere. Rebuild the profile. Fewer placements is a better score.
 *
 * The fit rule is public: length, net change, and the elevation the span
 * passes through. The solver uses only that, not the hidden profile.
 */

import { dayLabel, puzzleNumber } from '../daily/date.ts';
import { rngFor } from '../daily/random.ts';

export interface ProfileGap {
  id: number;
  from: number;
  to: number;
  net: number;
  /** How many steps from `from` until the hinted elevation. */
  hintStep: number;
  hintElev: number;
}

export interface Segment {
  id: string;
  deltas: number[];
}

export interface SwitchbackPuzzle {
  date: string;
  number: number;
  /** Full profile, in hundreds of feet. Interiors of gaps are the hidden part. */
  profile: number[];
  gaps: ProfileGap[];
  tray: Segment[];
}

const LENGTH = 15;

function buildProfile(rng: () => number): number[] {
  const elev = [6 + Math.floor(rng() * 4)];
  for (let i = 1; i < LENGTH; i++) {
    const climbing = i < 9;
    const choices = climbing ? [1, 2, 2, 3, -1] : [-1, -2, -2, -3, 1];
    const step = choices[Math.floor(rng() * choices.length)]!;
    elev.push(Math.min(22, Math.max(3, elev[i - 1]! + step)));
  }
  return elev;
}

function pickGaps(rng: () => number): { from: number; to: number }[] {
  for (let attempt = 0; attempt < 40; attempt++) {
    const gaps: { from: number; to: number }[] = [];
    let cursor = 1;
    let ok = true;
    for (let g = 0; g < 3; g++) {
      const span = rng() < 0.45 ? 2 : 3;
      const remain = 2 - g;
      const latestFrom = LENGTH - 2 - remain * 3 - span;
      if (cursor > latestFrom) {
        ok = false;
        break;
      }
      const slack = latestFrom - cursor;
      const from = cursor + Math.floor(rng() * (slack + 1));
      const to = from + span;
      if (to >= LENGTH - 1) {
        ok = false;
        break;
      }
      gaps.push({ from, to });
      cursor = to + 1;
    }
    if (ok && gaps.length === 3) return gaps;
  }
  return [
    { from: 1, to: 3 },
    { from: 5, to: 7 },
    { from: 9, to: 12 },
  ];
}

function deltasBetween(profile: readonly number[], from: number, to: number): number[] {
  const deltas: number[] = [];
  for (let i = from + 1; i <= to; i++) deltas.push(profile[i]! - profile[i - 1]!);
  return deltas;
}

function hintFor(profile: readonly number[], from: number, deltas: readonly number[]): { hintStep: number; hintElev: number } {
  const hintStep = Math.max(1, Math.ceil(deltas.length / 2));
  let elev = profile[from]!;
  for (let i = 0; i < hintStep; i++) elev += deltas[i]!;
  return { hintStep, hintElev: elev };
}

export function anchorElev(puzzle: SwitchbackPuzzle, index: number): number {
  return puzzle.profile[index]!;
}

/** Public fit rule. A decoy can share a net change and still miss the hint. */
export function segmentFits(gap: ProfileGap, segment: Segment, fromElev: number): boolean {
  if (segment.deltas.length !== gap.to - gap.from) return false;
  let elev = fromElev;
  let net = 0;
  for (let i = 0; i < segment.deltas.length; i++) {
    elev += segment.deltas[i]!;
    net += segment.deltas[i]!;
    if (i + 1 === gap.hintStep && elev !== gap.hintElev) return false;
  }
  return net === gap.net;
}

/**
 * One piece per gap, using the fit rule only. Null when a gap is ambiguous
 * or a piece would have to be reused.
 */
export function solveSwitchback(puzzle: SwitchbackPuzzle): Record<number, string> | null {
  const assignment: Record<number, string> = {};
  const used = new Set<string>();
  for (const gap of puzzle.gaps) {
    const fromElev = puzzle.profile[gap.from]!;
    const fits = puzzle.tray.filter((segment) => !used.has(segment.id) && segmentFits(gap, segment, fromElev));
    if (fits.length !== 1) return null;
    assignment[gap.id] = fits[0]!.id;
    used.add(fits[0]!.id);
  }
  return assignment;
}

function decoyFrom(deltas: readonly number[]): number[] {
  const copy = [...deltas];
  copy[0] = copy[0]! + 1;
  if (copy.length > 1) copy[copy.length - 1] = copy[copy.length - 1]! - 1;
  else copy[0] = copy[0]! + 1;
  return copy;
}

function assemble(date: string, profile: number[], spans: { from: number; to: number }[], rng: () => number): SwitchbackPuzzle | null {
  const gaps: ProfileGap[] = spans.map((span, id) => {
    const deltas = deltasBetween(profile, span.from, span.to);
    const hint = hintFor(profile, span.from, deltas);
    return { id, from: span.from, to: span.to, net: deltas.reduce((sum, step) => sum + step, 0), ...hint };
  });
  const pieces: Segment[] = gaps.map((gap) => ({
    id: `g${gap.id}`,
    deltas: deltasBetween(profile, gap.from, gap.to),
  }));
  const tray = [...pieces, { id: 'decoy', deltas: decoyFrom(pieces[0]!.deltas) }];
  for (let i = tray.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const swap = tray[i]!;
    tray[i] = tray[j]!;
    tray[j] = swap;
  }
  const puzzle: SwitchbackPuzzle = { date, number: puzzleNumber(date), profile, gaps, tray };
  const solved = solveSwitchback(puzzle);
  if (!solved) return null;
  for (const gap of gaps) {
    if (solved[gap.id] !== `g${gap.id}`) return null;
  }
  return puzzle;
}

export function buildSwitchback(date: string): SwitchbackPuzzle {
  const rng = rngFor(date, 'switchback');
  for (let attempt = 0; attempt < 60; attempt++) {
    const profile = buildProfile(rng);
    const spans = pickGaps(rng);
    const puzzle = assemble(date, profile, spans, rng);
    if (puzzle) return puzzle;
  }
  const profile = [4, 6, 8, 7, 9, 11, 13, 12, 14, 16, 14, 12, 11, 9, 8];
  const spans = [
    { from: 1, to: 3 },
    { from: 5, to: 7 },
    { from: 10, to: 12 },
  ];
  const fallback = assemble(date, profile, spans, rng);
  if (!fallback) throw new Error(`Switchback failed to build ${date}`);
  return fallback;
}

const cache = new Map<string, SwitchbackPuzzle>();

export function switchbackFor(date: string): SwitchbackPuzzle {
  const hit = cache.get(date);
  if (hit) return hit;
  const puzzle = buildSwitchback(date);
  cache.set(date, puzzle);
  return puzzle;
}

/** Elevations produced by laying `deltas` onto `fromElev`, including the end. */
export function lay(fromElev: number, deltas: readonly number[]): number[] {
  const points = [fromElev];
  for (const step of deltas) points.push(points[points.length - 1]! + step);
  return points;
}

export function shareSwitchback(date: string, moves: number, streak: number): string {
  const label = moves === 3 ? 'Clean rebuild' : `Rebuilt in ${moves} moves`;
  return [`Switchback · ${dayLabel(date)}`, label, `Streak ${streak}`].join('\n');
}
