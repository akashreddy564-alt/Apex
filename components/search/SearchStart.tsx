import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Skeleton } from '@/components/motion';
import { CuratedTrails } from '@/components/search/CuratedTrails';
import { LinkRow } from '@/components/search/PlaceLinks';
import { FilterChips } from '@/components/search/FilterChips';
import { SearchChip } from '@/components/search/SearchChip';
import { Note, SectionTitle } from '@/components/search/SectionTitle';
import { TrailResultRow } from '@/components/search/TrailResultRow';
import { useColors } from '@/hooks/useColors';
import type { Here } from '@/hooks/useHere';
import type { OpenTrail } from '@/hooks/useOpenTrail';
import { useYourStatsByTrail } from '@/hooks/useYourTrailStats';
import { queryClient } from '@/lib/queryClient';
import { say } from '@/lib/say';
import { NO_CHIPS, toggleChip, type Chips } from '@/lib/searchChips';
import { CATALOG_TRAILS } from '@/lib/catalog';
import { CLOSE_TITLE, DRIVE_TITLE } from '@/lib/searchLabels';
import { trailsMix } from '@/lib/trailSearch';
import type { NearMix, TrailHit } from '@/lib/trailSearchRules';
import { within } from '@/lib/within';
import { useRecentSearches } from '@/stores/recentSearchStore';
import { useSearchMap } from '@/stores/searchMapStore';
import { fonts } from '@/theme/tokens';

const MINUTE_MS = 60_000;
/** After this the 23 trails show instead. */
const LOOKUP_WAIT_MS = 4000;
const LOST = 'Couldn’t find your location. Try again.';

interface Nearby extends NearMix {
  /** Nothing failed, so there is no need to look again soon. */
  complete: boolean;
}

async function lookNearby(near: [number, number]): Promise<Nearby> {
  const { close, drive, state } = await trailsMix(near);
  return { close, drive, complete: state === 'ok' };
}

/** The 23 trails as pins, for a hiker without location. */
const CURATED_PINS: TrailHit[] = CATALOG_TRAILS.flatMap((trail) => {
  const start = trail.trailhead ?? trail.path.coordinates[0];
  return start ? [{ id: trail.id, name: trail.name, region: trail.region, tag: null, wellKnown: true, point: [start[0], start[1]] as [number, number], awayM: null }] : [];
});

/** The best close trails, and the best to drive to. */
function useTrailsNearHere(near: [number, number] | null) {
  return useQuery(
    {
      queryKey: ['trailSearch', 'start', near],
      queryFn: async (): Promise<Nearby> => (await within(LOOKUP_WAIT_MS, lookNearby(near!))) ?? { close: [], drive: [], complete: false },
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
  onSearch: (text: string, chips?: Chips) => void;
}

/** Before anything is typed: the filters under the map, recent searches, then trails. */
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
  const count = nearby.data ? nearby.data.close.length + nearby.data.drive.length : 0;
  const waiting = near ? nearby.isPending || (nearby.isFetching && count === 0) : here.checking;
  const found = near && count > 0 ? nearby.data! : null;
  const pins = useMemo(() => (found ? [...found.close, ...found.drive] : CURATED_PINS), [found]);
  const showOnMap = useSearchMap((s) => s.show);
  const aim = useSearchMap((s) => s.aim);
  useEffect(() => {
    if (waiting && near) aim({ point: near, you: true });
  }, [waiting, near, aim]);
  useEffect(() => {
    if (!waiting) showOnMap(pins, found && near ? { point: near, you: true } : null);
  }, [waiting, pins, found, near, showOnMap]);
  const section = (title: string, hits: TrailHit[]) =>
    hits.length > 0 ? (
      <>
        <SectionTitle>{title}</SectionTitle>
        {hits.map((trail) => (
          <TrailResultRow key={trail.id} trail={trail} yours={yours.get(trail.id)} opener={opener} onOpen={opener.open} />
        ))}
      </>
    ) : null;

  return (
    <View>
      <FilterChips asked={{}} chips={NO_CHIPS} onChip={(chip) => onSearch('Near me', toggleChip(chip, {}, NO_CHIPS))}>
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
      </FilterChips>
      {notFound ? <Note>{LOST}</Note> : null}
      <RecentSearches onSearch={onSearch} />
      {waiting ? (
        // Usually a moment, so nothing flashes by.
        <Animated.View entering={FadeIn.delay(150)} style={{ paddingTop: 48 }}>
          <Skeleton shape="line" count={6} />
        </Animated.View>
      ) : found ? (
        <>
          {section(CLOSE_TITLE, found.close)}
          {section(DRIVE_TITLE, found.drive)}
        </>
      ) : (
        <CuratedTrails onOpen={opener.open} />
      )}
    </View>
  );
}
