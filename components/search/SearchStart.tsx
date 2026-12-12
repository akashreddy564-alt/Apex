import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Skeleton } from '@/components/motion';
import { CuratedTrails } from '@/components/search/CuratedTrails';
import { LinkRow } from '@/components/search/PlaceLinks';
import { ChipRow, SearchChip } from '@/components/search/SearchChip';
import { Note, SectionTitle } from '@/components/search/SectionTitle';
import { TrailResultRow } from '@/components/search/TrailResultRow';
import { useColors } from '@/hooks/useColors';
import type { Here } from '@/hooks/useHere';
import type { OpenTrail } from '@/hooks/useOpenTrail';
import { useYourStatsByTrail } from '@/hooks/useYourTrailStats';
import { queryClient } from '@/lib/queryClient';
import { say } from '@/lib/say';
import { suggestedSearches } from '@/lib/searchSuggestions';
import { trailsNear } from '@/lib/trailSearch';
import type { TrailHit } from '@/lib/trailSearchRules';
import { within } from '@/lib/within';
import { useRecentSearches } from '@/stores/recentSearchStore';
import { fonts } from '@/theme/tokens';

const MINUTE_MS = 60_000;
/** After this the 23 trails show instead. */
const LOOKUP_WAIT_MS = 4000;
const LOST = 'Couldn’t find your location. Try again.';

interface Nearby {
  title: string;
  hits: TrailHit[];
  /** Nothing failed, so there is no need to look again soon. */
  complete: boolean;
}

async function lookNearby(near: [number, number]): Promise<Nearby> {
  const known = await trailsNear(near, { known: true });
  if (known.hits.length > 0) return { title: 'Well-known near you', hits: known.hits, complete: true };
  const any = await trailsNear(near, { limit: 10 });
  return { title: 'Trails near you', hits: any.hits, complete: known.state === 'ok' && any.state === 'ok' };
}

/** Well-known trails near the hiker, else the nearest of any kind. */
function useTrailsNearHere(near: [number, number] | null) {
  return useQuery(
    {
      queryKey: ['trailSearch', 'start', near],
      queryFn: async (): Promise<Nearby> => (await within(LOOKUP_WAIT_MS, lookNearby(near!))) ?? { title: '', hits: [], complete: false },
      enabled: near !== null,
      staleTime: ({ state }) => (state.data?.complete ? 5 * MINUTE_MS : 0),
      gcTime: 5 * MINUTE_MS,
      // The list on screen stays as it is.
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
    queryClient,
  );
}

function RecentSearches({ onSearch }: { onSearch: (text: string) => void }) {
  const c = useColors();
  const { items, remove, clear } = useRecentSearches();
  if (items.length === 0) return null;
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text accessibilityRole="header" style={{ flex: 1, color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>
          Recent searches
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Clear recent searches" onPress={clear} style={{ minHeight: 44, minWidth: 60, justifyContent: 'center', alignItems: 'flex-end' }}>
          <Text style={{ color: c.climb, fontFamily: fonts.uiMedium, fontSize: 14 }}>Clear</Text>
        </Pressable>
      </View>
      {items.map((item) => (
        <LinkRow key={item} icon="recent" label={item} onPress={() => onSearch(item)} onRemove={() => remove(item)} />
      ))}
    </View>
  );
}

interface SearchStartProps {
  here: Here;
  opener: OpenTrail;
  onSearch: (text: string) => void;
}

/** Before anything is typed: recent searches, suggestions, then trails. */
export function SearchStart({ here, opener, onSearch }: SearchStartProps) {
  const yours = useYourStatsByTrail();
  const [tapped, setTapped] = useState(false);
  // Once the 23 trails show, a position that turns up by itself doesn't replace them.
  const settled = useRef(false);
  if (!here.near && !here.checking) settled.current = true;
  const notFound = tapped && here.lost;
  useEffect(() => {
    if (notFound) say(LOST);
  }, [notFound]);
  const near = here.late && settled.current ? null : here.near;
  const nearby = useTrailsNearHere(near);
  const waiting = near ? nearby.isPending || (nearby.isFetching && !nearby.data?.hits.length) : here.checking;
  const found = near && nearby.data?.hits.length ? nearby.data : null;

  return (
    <View>
      <RecentSearches onSearch={onSearch} />
      <ChipRow>
        <SearchChip
          label="Near me"
          pin
          busy={here.finding && !near}
          onPress={() => {
            if (near) {
              onSearch('Near me');
              return;
            }
            setTapped(true);
            void here.findMe();
          }}
        />
        {suggestedSearches(new Date().getMonth() + 1).map((text) => (
          <SearchChip key={text} label={text} onPress={() => onSearch(text)} />
        ))}
      </ChipRow>
      {notFound ? <Note>{LOST}</Note> : null}
      {waiting ? (
        // Usually a moment, so nothing flashes by.
        <Animated.View entering={FadeIn.delay(150)} style={{ paddingTop: 48 }}>
          <Skeleton shape="line" count={6} />
        </Animated.View>
      ) : found ? (
        <>
          <SectionTitle>{found.title}</SectionTitle>
          {found.hits.map((trail) => (
            <TrailResultRow key={trail.id} trail={trail} yours={yours.get(trail.id)} opener={opener} onOpen={opener.open} />
          ))}
        </>
      ) : (
        <CuratedTrails onOpen={opener.open} />
      )}
    </View>
  );
}
