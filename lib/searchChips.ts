/**
 * The chips over a place's trails: Summits, Waterfalls, Easier, In town. Pure.
 * The typed text can set one too ("waterfalls near Denver"); a tap wins.
 */
import type { Filters } from './searchText.ts';

export type Chip = 'summit' | 'waterfall' | 'easier' | 'inTown';

/** null: as the text says. 'none': cleared by a tap, whatever the text says. */
export interface Chips {
  feature: 'summit' | 'waterfall' | 'none' | null;
  effort: 'easier' | 'none' | null;
  inTown: boolean;
}

export const NO_CHIPS: Chips = { feature: null, effort: null, inTown: false };

export function chipOn(chip: Chip, asked: Filters, chips: Chips): boolean {
  if (chip === 'inTown') return chips.inTown;
  if (chip === 'easier') return (chips.effort ?? asked.effort) === 'easier';
  return (chips.feature ?? asked.feature) === chip;
}

export function toggleChip(chip: Chip, asked: Filters, chips: Chips): Chips {
  const on = chipOn(chip, asked, chips);
  if (chip === 'inTown') return { ...chips, inTown: !on };
  if (chip === 'easier') return { ...chips, effort: on ? (asked.effort ? 'none' : null) : 'easier' };
  return { ...chips, feature: on ? (asked.feature ? 'none' : null) : chip };
}

/** True when a chip filters the trails; one cleared by a tap doesn't. */
export function anyChipSet({ feature, effort, inTown }: Chips): boolean {
  return inTown || (feature !== null && feature !== 'none') || effort === 'easier';
}

/** For `runSearch`, where a key that is there but undefined clears the typed word. */
export function chipFilters({ feature, effort }: Chips): Filters {
  return {
    ...(feature && { feature: feature === 'none' ? undefined : feature }),
    ...(effort && { effort: effort === 'none' ? undefined : effort }),
  };
}

/** The same chips for another place, once its name replaces the text. Only what a chip can show. */
export function carryChips(asked: Filters, chips: Chips): Chips {
  const on = (chip: Chip) => chipOn(chip, asked, chips);
  return {
    feature: on('summit') ? 'summit' : on('waterfall') ? 'waterfall' : null,
    effort: on('easier') ? 'easier' : null,
    inTown: chips.inTown,
  };
}
