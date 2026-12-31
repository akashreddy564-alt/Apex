/**
 * The chips over a place's trails, like a trail app's filter row: a sort
 * (Closest), features (Summits, Waterfalls, Lakes), effort (Easier, Harder),
 * shape (Loop) and distance (In town, 10 mi, 25 mi). Pure.
 * The typed text can set a filter too ("waterfalls near Denver"); a tap wins.
 */
import type { Feature, Filters } from './searchText.ts';

export type Chip =
  | 'closest'
  | Feature
  | 'easier' | 'harder'
  | 'loop'
  | 'inTown' | 'within10' | 'within25';

/** The row, in order. `nearOnly`: needs a point to measure from, which a whole state has none of. */
export const FILTER_CHIPS: readonly { chip: Chip; label: string; nearOnly?: boolean }[] = [
  { chip: 'closest', label: 'Closest', nearOnly: true },
  { chip: 'summit', label: 'Summits' },
  { chip: 'waterfall', label: 'Waterfalls' },
  { chip: 'lake', label: 'Lakes' },
  { chip: 'easier', label: 'Easier' },
  { chip: 'harder', label: 'Harder' },
  { chip: 'loop', label: 'Loop' },
  { chip: 'inTown', label: 'In town', nearOnly: true },
  { chip: 'within10', label: '10 mi', nearOnly: true },
  { chip: 'within25', label: '25 mi', nearOnly: true },
];

/** Miles a distance chip keeps the list within. In town is 5. */
export type Within = 5 | 10 | 25;

/** null: as the text says. 'none': cleared by a tap, whatever the text says. */
export interface Chips {
  feature: Feature | 'none' | null;
  effort: 'easier' | 'harder' | 'none' | null;
  shape: 'loop' | 'none' | null;
  /** One distance at a time; null: as far as the text, or the search, goes. */
  within: Within | null;
  /** Nearest first, in one list, instead of well known first. */
  closest: boolean;
}

export const NO_CHIPS: Chips = { feature: null, effort: null, shape: null, within: null, closest: false };

const WITHIN: Partial<Record<Chip, Within>> = { inTown: 5, within10: 10, within25: 25 };
const FEATURES: readonly Feature[] = ['summit', 'waterfall', 'lake'];
const METRES_PER_MILE = 1609.344;

export function chipOn(chip: Chip, asked: Filters, chips: Chips): boolean {
  if (chip === 'closest') return chips.closest;
  const within = WITHIN[chip];
  if (within) return chips.within === within;
  if (chip === 'easier' || chip === 'harder') return (chips.effort ?? asked.effort) === chip;
  if (chip === 'loop') return (chips.shape ?? asked.shape) === 'loop';
  return (chips.feature ?? asked.feature) === chip;
}

export function toggleChip(chip: Chip, asked: Filters, chips: Chips): Chips {
  const on = chipOn(chip, asked, chips);
  if (chip === 'closest') return { ...chips, closest: !on };
  const within = WITHIN[chip];
  if (within) return { ...chips, within: on ? null : within };
  if (chip === 'easier' || chip === 'harder') return { ...chips, effort: on ? (asked.effort ? 'none' : null) : chip };
  if (chip === 'loop') return { ...chips, shape: on ? (asked.shape ? 'none' : null) : 'loop' };
  if (!isFeature(chip)) return chips;
  return { ...chips, feature: on ? (asked.feature ? 'none' : null) : chip };
}

function isFeature(chip: Chip): chip is Feature {
  return (FEATURES as readonly string[]).includes(chip);
}

/** True when a chip changes which trails show. One cleared by a tap doesn't, and nor does the sort. */
export function anyChipSet({ feature, effort, shape, within }: Chips): boolean {
  return within !== null || (feature !== null && feature !== 'none') || (effort !== null && effort !== 'none') || shape === 'loop';
}

/** For `runSearch`, where a key that is there but undefined clears the typed word. */
export function chipFilters({ feature, effort, shape }: Chips): Filters {
  return {
    ...(feature && { feature: feature === 'none' ? undefined : feature }),
    ...(effort && { effort: effort === 'none' ? undefined : effort }),
    ...(shape && { shape: shape === 'none' ? undefined : shape }),
  };
}

/** Metres the distance chip asks for, or null. */
export function chipRadiusM({ within }: Chips): number | null {
  return within === null ? null : Math.round(within * METRES_PER_MILE);
}

/** The same chips for another place, once its name replaces the text. Only what a chip can show. */
export function carryChips(asked: Filters, chips: Chips): Chips {
  const on = (chip: Chip) => chipOn(chip, asked, chips);
  return {
    feature: FEATURES.find((feature) => on(feature)) ?? null,
    effort: on('easier') ? 'easier' : on('harder') ? 'harder' : null,
    shape: on('loop') ? 'loop' : null,
    within: chips.within,
    closest: chips.closest,
  };
}
