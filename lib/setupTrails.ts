import type { DistanceBand, Interest } from './onboarding.ts';

/**
 * Which three trails setup shows. Pure, so node tests can run it. Every length
 * here is the whole hike's, from lib/trailPlan: the nearby list's own lengths
 * double loops and count one path of a park.
 */

export type SetupFeature = 'summit' | 'lake' | 'waterfall';

const FEATURE_OF: Partial<Record<Interest, SetupFeature>> = { Summits: 'summit', Lakes: 'lake', Waterfalls: 'waterfall' };

/** What to look for. Empty when anything will do. */
export function featuresOf(interests: readonly Interest[]): SetupFeature[] {
  return interests.flatMap((interest) => FEATURE_OF[interest] ?? []);
}

const KM_PER_MILE = 1.609344;
const BAND_KM: Record<DistanceBand, { min: number; max: number }> = {
  short: { min: 0, max: 5 * KM_PER_MILE },
  medium: { min: 5 * KM_PER_MILE, max: 10 * KM_PER_MILE },
  long: { min: 10 * KM_PER_MILE, max: Infinity },
};

export function bandKm(band: DistanceBand | null): { min: number; max: number } {
  return band ? BAND_KM[band] : { min: 0, max: Infinity };
}

export interface SetupCandidate {
  id: string;
  name: string;
  /** What the trail has that was asked for; null when it only happens to be near. */
  feature: SetupFeature | null;
  /** The whole hike, from its plan. */
  km: number;
  awayM: number;
  wellKnown: boolean;
}

export const SETUP_COUNT = 3;
/** Shorter than this isn't a hike worth showing first. */
const MIN_KM = 1;
/** Well-known trails come before the rest: this is wider than the whole search. */
const KNOWN_BONUS_M = 100_000;
/** Named for it ("Twin Falls") beats only passing near one. */
const NAMED_BONUS_M = 30_000;
const NAMED: Record<SetupFeature, RegExp> = {
  lake: /\b(lakes?|ponds?|tarn)\b/i,
  waterfall: /\b(falls?|cascades?|waterfalls?)\b/i,
  summit: /\b(peak|mount|mountain|mt|summit|butte|dome|knob)\b/i,
};
/** Under a mile and a half is mostly laps of a city pond: it goes after every proper hike in reach. */
const STROLL_KM = 2.4;
const STROLL_COST_M = 250_000;

export interface SetupChoice {
  picks: SetupCandidate[];
  /** Every pick has what was asked for, at the length asked for. */
  fits: boolean;
}

/**
 * Up to three: ones that fit both answers first, then the right kind at any
 * length, then whatever is near. Takes turns between the things asked for, so
 * lakes and waterfalls both show.
 */
export function pickSetupTrails(candidates: readonly SetupCandidate[], features: readonly SetupFeature[], band: DistanceBand | null): SetupChoice {
  const { min, max } = bandKm(band);
  const inBand = (c: SetupCandidate) => c.km >= min && c.km <= max;
  const wanted = (c: SetupCandidate) => features.length === 0 || (c.feature !== null && features.includes(c.feature));
  const cost = (c: SetupCandidate) => c.awayM - (c.wellKnown ? KNOWN_BONUS_M : 0) - (c.feature && NAMED[c.feature].test(c.name) ? NAMED_BONUS_M : 0) + (c.km < STROLL_KM ? STROLL_COST_M : 0);
  const pool = candidates.filter((c) => c.km >= MIN_KM).sort((a, b) => cost(a) - cost(b));

  const picks: SetupCandidate[] = [];
  const take = (c: SetupCandidate | undefined) => {
    if (!c || picks.length >= SETUP_COUNT || picks.some((p) => p.id === c.id)) return false;
    picks.push(c);
    return true;
  };
  const takeTurns = (list: SetupCandidate[]) => {
    if (features.length === 0) {
      list.forEach(take);
      return;
    }
    let found = true;
    while (found && picks.length < SETUP_COUNT) {
      found = false;
      for (const feature of features) {
        if (take(list.find((c) => c.feature === feature && !picks.some((p) => p.id === c.id)))) found = true;
      }
    }
  };
  takeTurns(pool.filter((c) => wanted(c) && inBand(c)));
  takeTurns(pool.filter(wanted));
  pool.forEach(take);
  return { picks, fits: picks.length > 0 && picks.every((c) => wanted(c) && inBand(c)) };
}

export const FEATURE_WORDS: Record<SetupFeature, string> = { summit: 'Summit', lake: 'Lake', waterfall: 'Waterfall' };
