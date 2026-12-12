import { useEffect, useRef } from 'react';
import { AccessibilityInfo } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';

import { Skeleton } from '@/components/motion';
import { ResultSections } from '@/components/search/ResultSections';
import type { Here } from '@/hooks/useHere';
import type { OpenTrail } from '@/hooks/useOpenTrail';
import { useTrailSearch } from '@/hooks/useTrailSearch';
import { carryChips, chipFilters, toggleChip, type Chips } from '@/lib/searchChips';
import { describeResult } from '@/lib/searchLabels';
import type { SearchPlace } from '@/lib/searchPlaces';
import type { SearchResult } from '@/lib/trailSearch';
import { useRecentSearches } from '@/stores/recentSearchStore';

const DIM = 0.6;

/** What the screen searches for. Text, place and chips change together. */
export interface Search {
  text: string;
  picked?: SearchPlace;
  chips: Chips;
  /** Tapped or submitted, not typed. */
  now: boolean;
}

/** Says what arrived each time a search settles. Queued, so it doesn't cut off the keyboard's own speech. */
function useSpokenResult(text: string, result: SearchResult | null, loading: boolean) {
  const waiting = useRef(true);
  useEffect(() => {
    if (loading) {
      waiting.current = true;
    } else if (waiting.current && result) {
      waiting.current = false;
      const { spoken } = describeResult(text, result);
      if (spoken) AccessibilityInfo.announceForAccessibilityWithOptions?.(spoken, { queue: true });
    }
  }, [text, result, loading]);
}

interface SearchResultsProps {
  search: Search;
  filters: ReturnType<typeof chipFilters>;
  here: Here;
  opener: OpenTrail;
  onSearch: (search: Search) => void;
}

/** Mounted only while there is text, so a new search never starts from an old one's results. */
export function SearchResults({ search, filters, here, opener, onSearch }: SearchResultsProps) {
  const { text, picked, chips, now } = search;
  const remember = useRecentSearches((s) => s.add);
  const { result, loading, retry } = useTrailSearch(text, {
    picked, filters, inTown: chips.inTown, now,
    near: here.near ?? (here.checking ? undefined : null),
  });
  useSpokenResult(text, result, loading);

  // Headings quote the text the results are for, not the one being typed.
  const shown = useRef(text);
  if (!loading) shown.current = text;

  const reduceMotion = useReducedMotion();
  const dim = useAnimatedStyle(() => {
    const opacity = loading ? DIM : 1;
    return { opacity: reduceMotion ? opacity : withTiming(opacity, { duration: 160 }) };
  }, [loading, reduceMotion]);

  if (!result) return <Skeleton shape="line" count={8} />;

  return (
    <Animated.View style={dim}>
      <ResultSections
        text={shown.current}
        result={result}
        chips={chips}
        here={here}
        opener={opener}
        retrying={loading}
        onOpen={(id) => {
          if (!loading) remember(text);
          opener.open(id);
        }}
        onChip={(chip) => onSearch({ ...search, chips: toggleChip(chip, result.asked, chips), now: true })}
        onPick={(place) => {
          remember(place.label);
          onSearch({ text: place.label, picked: place, chips: carryChips(result.asked, chips), now: true });
        }}
        onNearMe={() => {
          onSearch({ text: 'Near me', chips, now: true });
          if (!here.near) void here.findMe();
        }}
        onRetry={retry}
      />
    </Animated.View>
  );
}
