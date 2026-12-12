import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { useHere, type Here } from '@/hooks/useHere';
import { useTrailsReady } from '@/hooks/useTrailsReady';
import { APEX_PICKS, pickNearby, type NearbyPicks } from '@/lib/homeNearby';
import { queryClient } from '@/lib/queryClient';
import { useOnboarding } from '@/stores/onboardingStore';

const FRESH_MS = 5 * 60_000;
/** Holds the hiker's position, so it starts with `trailSearch`, which is never saved. */
const KEY = ['trailSearch', 'home'];

/** Earlier picks still in memory, newest first. */
const earlierPicks = (): NearbyPicks[] =>
  queryClient
    .getQueryCache()
    .findAll({ queryKey: KEY })
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
    .flatMap((query) => (query.state.data as NearbyPicks | undefined) ?? []);

interface NearbyTrails {
  /** Null only before the first trails are known. */
  picks: NearbyPicks | null;
  /** The trails on screen are the ones for hikers without location. */
  anywhere: boolean;
  /** Looking for the hiker, or for trails near them. */
  busy: boolean;
  lost: boolean;
  findMe: Here['findMe'];
}

/** Home's nearby row: what is on screen stays until something newer has loaded. */
export function useNearbyTrails(): NearbyTrails {
  const { near, checking, finding, lost, findMe, recheck } = useHere();
  const ready = useTrailsReady();
  const { data, isFetching } = useQuery(
    {
      queryKey: [...KEY, near],
      queryFn: () => pickNearby(near!, earlierPicks()),
      enabled: near !== null && ready,
      staleTime: ({ state }) => (state.data?.complete ? FRESH_MS : 0),
      gcTime: FRESH_MS,
      refetchOnWindowFocus: false,
    },
    queryClient,
  );

  const latest = useRef(near);
  latest.current = near;
  /** Back on Home: a move loads new trails by itself, the same place only when the answer is old or failed. */
  const refresh = useCallback(() => {
    recheck();
    const query = queryClient.getQueryCache().find<NearbyPicks>({ queryKey: [...KEY, latest.current] });
    if (!query?.state.data || query.state.fetchStatus !== 'idle') return;
    if (query.isStaleByTime(query.state.data.complete ? FRESH_MS : 0)) query.fetch().catch(() => undefined);
  }, [recheck]);

  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      refresh();
      return () => {
        focused.current = false;
      };
    }, [refresh]),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && focused.current) refresh();
    });
    return () => sub.remove();
  }, [refresh]);
  // Onboarding asks for location.
  const seen = useOnboarding((s) => s.seen);
  useEffect(recheck, [seen, recheck]);

  const shown = useRef<NearbyPicks | null>(null);
  const settled = near ? data : checking ? null : APEX_PICKS;
  if (settled) shown.current = settled;
  const anywhere = shown.current === APEX_PICKS;
  return { picks: shown.current, anywhere, busy: finding || (near !== null && isFetching), lost, findMe };
}
