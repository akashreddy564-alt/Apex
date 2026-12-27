import { useEffect, useRef } from 'react';
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';

import { Skeleton } from '@/components/motion';
import { FilterChips } from '@/components/search/FilterChips';
import { ResultSections } from '@/components/search/ResultSections';
import type { Here } from '@/hooks/useHere';
import type { OpenTrail } from '@/hooks/useOpenTrail';
import { useTrailSearch } from '@/hooks/useTrailSearch';
import { carryChips, chipFilters, chipRadiusM, NO_CHIPS, toggleChip, type Chips } from '@/lib/searchChips';
import { describeResult } from '@/lib/searchLabels';
import { say } from '@/lib/say';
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

interface Shown {
  text: string;
  chips: Chips;
  place: string;
  /** Null until the place's trails have loaded. */
  heading: string | null;
}

/** The heading of the first answer stays for the same place, so tapping a chip never moves the chips. */
function settle(was: Shown, text: string, chips: Chips, result: SearchResult): Shown {
  const place = result.place?.id ?? (result.nearMe ? 'near me' : '');
  const { heading, answered } = describeResult(text, result);
  const same = was.text === text && was.place === place && was.heading !== null;
  return { text, chips, place, heading: same ? was.heading : answered ? heading : null };
}

/** Says what arrived each time a search settles, then each change of the location note under it. */
function useSpokenResult(spoken: string, note: string | null, loading: boolean) {
  const waiting = useRef(true);
  const noted = useRef<string | null>(null);
  useEffect(() => {
    if (loading) {
      waiting.current = true;
      return;
    }
    const words = waiting.current ? [spoken, note].filter(Boolean).join(' ') : note !== noted.current ? note : null;
    noted.current = note;
    if (!words) return;
    waiting.current = false;
    say(words);
  }, [spoken, note, loading]);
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
  const inTown = chips.within === 5;
  const { result, loading, retry } = useTrailSearch(text, {
    picked, filters, inTown, withinM: inTown ? null : chipRadiusM(chips), now,
    near: here.near ?? (here.checking ? undefined : null),
  });

  // What the results on screen are for, not what is being typed or tapped.
  const shown = useRef<Shown>({ text, chips, place: '', heading: null });
  if (!loading && result) shown.current = settle(shown.current, text, chips, result);
  const view = result && describeResult(shown.current.text, result, shown.current.heading);
  const locationNote = here.finding
    ? 'Finding your location'
    : here.lost
      ? 'Couldn’t find your location. Try again.'
      : 'Allow location to see trails near you.';
  useSpokenResult(view?.spoken ?? '', result?.status === 'needs-location' ? locationNote : null, loading);

  const reduceMotion = useReducedMotion();
  const dim = useAnimatedStyle(() => {
    const opacity = loading ? DIM : 1;
    return { opacity: reduceMotion ? opacity : withTiming(opacity, { duration: 160 }) };
  }, [loading, reduceMotion]);

  if (!result || !view) {
    return (
      <>
        {/* Tapped on the start page, the chips stay while its first answer loads. */}
        {chips === NO_CHIPS ? null : (
          <FilterChips asked={{}} chips={chips} onChip={(chip) => onSearch({ ...search, chips: toggleChip(chip, {}, chips), now: true })} />
        )}
        <Skeleton shape="line" count={8} />
      </>
    );
  }

  return (
    <Animated.View style={dim}>
      <ResultSections
        result={result}
        view={view}
        chips={chips}
        shownChips={shown.current.chips}
        locationNote={locationNote}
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
          onSearch({ text: 'Near me', chips: NO_CHIPS, now: true });
          if (!here.near) void here.findMe();
        }}
        onRetry={retry}
      />
    </Animated.View>
  );
}
