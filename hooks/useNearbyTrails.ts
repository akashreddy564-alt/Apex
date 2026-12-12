import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useHere, type Here } from '@/hooks/useHere';
import { useTrailsReady } from '@/hooks/useTrailsReady';
import { APEX_PICKS, pickNearby, type NearbyPicks } from '@/lib/homeNearby';
import { queryClient } from '@/lib/queryClient';
import { useOnboarding } from '@/stores/onboardingStore';

const FRESH_MS = 5 * 60_000;
/** How long the first trails wait for the hiker's position. */
const POSITION_WAIT_MS = 4000;
/** A position this soon after a return is part of it, so it may still change the row. */
const RETURN_MS = 1500;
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
  /** Looking for the hiker. */
  finding: boolean;
  /** Looking for trails near them. */
  loading: boolean;
  lost: boolean;
  findMe: Here['findMe'];
}

/**
 * Home's nearby row: what is on screen stays until something newer has loaded,
 * and a late position nobody asked for waits until the hiker comes back.
 */
export function useNearbyTrails(): NearbyTrails {
  const { near: found, checking, finding, lost, late, findMe, recheck } = useHere({ watchApp: false });
  const ready = useTrailsReady();
  const [inView, setInView] = useState(false);
  const [waited, setWaited] = useState(false);
  /** The hiker just came back, or has since the position came. */
  const [returned, setReturned] = useState(false);
  const shown = useRef<NearbyPicks | null>(null);

  const held = late && !returned && shown.current === APEX_PICKS;
  const near = held ? null : found;
  const { data, isFetching } = useQuery(
    {
      queryKey: [...KEY, near],
      queryFn: () => pickNearby(near!, earlierPicks()),
      enabled: near !== null && ready && inView,
      staleTime: ({ state }) => (state.data?.complete ? FRESH_MS : 0),
      gcTime: FRESH_MS,
      refetchOnWindowFocus: false,
    },
    queryClient,
  );

  const latest = useRef({ found, near });
  latest.current = { found, near };
  const returning = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Back on Home: a move loads new trails by itself, the same place only when the answer is old or failed. */
  const refresh = useCallback(() => {
    recheck();
    setReturned(true);
    clearTimeout(returning.current);
    returning.current = setTimeout(() => setReturned(latest.current.found !== null), RETURN_MS);
    const query = queryClient.getQueryCache().find<NearbyPicks>({ queryKey: [...KEY, latest.current.near] });
    if (!query?.state.data || query.state.fetchStatus !== 'idle') return;
    if (query.isStaleByTime(query.state.data.complete ? FRESH_MS : 0)) query.fetch().catch(() => undefined);
  }, [recheck]);

  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      setInView(true);
      refresh();
      return () => {
        focused.current = false;
        setInView(false);
      };
    }, [refresh]),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && focused.current) refresh();
    });
    const timer = setTimeout(() => setWaited(true), POSITION_WAIT_MS);
    return () => {
      sub.remove();
      clearTimeout(timer);
      clearTimeout(returning.current);
    };
  }, [refresh]);
  // Onboarding asks for location.
  const seen = useOnboarding((s) => s.seen);
  useEffect(recheck, [seen, recheck]);

  const settled = near ? data : checking || (finding && !waited) ? null : APEX_PICKS;
  if (settled) shown.current = settled;
  return { picks: shown.current, anywhere: shown.current === APEX_PICKS, finding, loading: near !== null && isFetching, lost, findMe };
}
