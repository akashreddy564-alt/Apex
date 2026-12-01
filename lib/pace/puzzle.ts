/**
 * Pace. A short trail of legs, some of them offering water, shelter, or a
 * view. Choose where to stop so you still have energy and you summit with as
 * much daylight as possible. The best daylight total is unique to the minute
 * even when two stop-lists tie; either list that hits it is the answer.
 */

import { dayLabel, puzzleNumber } from '../daily/date.ts';
import { rngFor } from '../daily/random.ts';

export const START_ENERGY = 64;
export const SUNSET = 400;
export const ENERGY_CAP = 100;

export type OfferKind = 'water' | 'shelter' | 'view';

export interface Offer {
  kind: OfferKind;
  minutes: number;
  energy: number;
}

export const OFFERS: Record<OfferKind, Offer> = {
  water: { kind: 'water', minutes: 15, energy: 32 },
  shelter: { kind: 'shelter', minutes: 45, energy: 58 },
  view: { kind: 'view', minutes: 12, energy: 0 },
};

export interface Leg {
  name: string;
  minutes: number;
  energy: number;
  offer: Offer | null;
}

export interface PacePuzzle {
  date: string;
  number: number;
  legs: Leg[];
}

export interface Walk {
  ok: boolean;
  arrival: number;
  /** Minutes of light left at the summit. 0 when the day fails. */
  light: number;
  failedAt: number | null;
  reason: 'bonk' | 'dark' | null;
  energyLeft: number;
}

const NAMES = ['Alder creek', 'Talus', 'Saddle', 'Basin', 'Headwall', 'Meadow', 'Col', 'Bench', 'Spur', 'Timberline'] as const;

export function walk(legs: readonly Leg[], take: readonly boolean[]): Walk {
  let energy = START_ENERGY;
  let time = 0;
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i]!;
    if (energy < leg.energy) return { ok: false, arrival: time, light: 0, failedAt: i, reason: 'bonk', energyLeft: energy };
    energy -= leg.energy;
    time += leg.minutes;
    if (time > SUNSET) return { ok: false, arrival: time, light: 0, failedAt: i, reason: 'dark', energyLeft: energy };
    if (take[i] && leg.offer) {
      time += leg.offer.minutes;
      if (time > SUNSET) return { ok: false, arrival: time, light: 0, failedAt: i, reason: 'dark', energyLeft: energy };
      energy = Math.min(ENERGY_CAP, energy + leg.offer.energy);
    }
  }
  return { ok: true, arrival: time, light: SUNSET - time, failedAt: null, reason: null, energyLeft: energy };
}

export interface PacePlan {
  take: boolean[];
  light: number;
}

/** The plan with the most daylight left. Ties break toward fewer stops, then a stable mask. */
export function solvePace(puzzle: PacePuzzle): PacePlan | null {
  const n = puzzle.legs.length;
  let best: { take: boolean[]; light: number; stops: number; mask: number } | null = null;
  for (let mask = 0; mask < 1 << n; mask++) {
    const take = puzzle.legs.map((leg, index) => Boolean(leg.offer) && (mask & (1 << index)) !== 0);
    const result = walk(puzzle.legs, take);
    if (!result.ok) continue;
    const stops = take.filter(Boolean).length;
    if (
      !best ||
      result.light > best.light ||
      (result.light === best.light && (stops < best.stops || (stops === best.stops && mask < best.mask)))
    ) {
      best = { take, light: result.light, stops, mask };
    }
  }
  return best ? { take: best.take, light: best.light } : null;
}

function offersOn(rng: () => number, n: number): (Offer | null)[] {
  const slots = Array.from({ length: n - 1 }, (_, index) => index);
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const swap = slots[i]!;
    slots[i] = slots[j]!;
    slots[j] = swap;
  }
  const chosen = slots.slice(0, 4);
  const kinds: OfferKind[] = ['water', 'water', 'shelter', 'view'];
  const offers: (Offer | null)[] = Array.from({ length: n }, () => null);
  chosen.forEach((index, order) => {
    offers[index] = OFFERS[kinds[order]!]!;
  });
  return offers;
}

function candidate(date: string, rng: () => number): PacePuzzle | null {
  const count = 6;
  const names = [...NAMES];
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const swap = names[i]!;
    names[i] = names[j]!;
    names[j] = swap;
  }
  const offers = offersOn(rng, count);
  const legs: Leg[] = [];
  for (let i = 0; i < count; i++) {
    legs.push({
      name: names[i]!,
      minutes: 36 + Math.floor(rng() * 16),
      energy: 18 + Math.floor(rng() * 10),
      offer: offers[i] ?? null,
    });
  }
  const puzzle: PacePuzzle = { date, number: puzzleNumber(date), legs };
  const best = solvePace(puzzle);
  if (!best || best.light <= 0) return null;
  if (walk(legs, legs.map(() => false)).ok) return null;
  const every = walk(legs, legs.map((leg) => leg.offer != null));
  if (every.ok && every.light >= best.light) return null;
  if (!best.take.some(Boolean)) return null;
  return puzzle;
}

export function buildPace(date: string): PacePuzzle {
  const rng = rngFor(date, 'pace');
  for (let attempt = 0; attempt < 80; attempt++) {
    const puzzle = candidate(date, rng);
    if (puzzle) return puzzle;
  }
  throw new Error(`Pace failed to build ${date}`);
}

const cache = new Map<string, PacePuzzle>();

export function paceFor(date: string): PacePuzzle {
  const hit = cache.get(date);
  if (hit) return hit;
  const puzzle = buildPace(date);
  cache.set(date, puzzle);
  return puzzle;
}

export function sharePace(date: string, light: number, streak: number): string {
  return [`Pace · ${dayLabel(date)}`, `Summit, ${light} min of light`, `Streak ${streak}`].join('\n');
}
