import type { ReactNode } from 'react';

import { ChipRow, SearchChip } from '@/components/search/SearchChip';
import { chipOn, FILTER_CHIPS, type Chip, type Chips } from '@/lib/searchChips';
import type { Filters } from '@/lib/searchText';

interface FilterChipsProps {
  list?: typeof FILTER_CHIPS;
  /** What the text itself asks for. */
  asked: Filters;
  chips: Chips;
  onChip: (chip: Chip) => void;
  /** Before the filters. */
  children?: ReactNode;
}

/** Closest, Summits, Waterfalls and the rest, on one line. */
export function FilterChips({ list = FILTER_CHIPS, asked, chips, onChip, children }: FilterChipsProps) {
  return (
    <ChipRow>
      {children}
      {list.map(({ chip, label }) => (
        <SearchChip key={chip} label={label} on={chipOn(chip, asked, chips)} onPress={() => onChip(chip)} />
      ))}
    </ChipRow>
  );
}
