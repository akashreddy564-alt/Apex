import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useTrailsReady } from '@/hooks/useTrailsReady';
import { markOffline } from '@/lib/connectivity';
import { queryClient } from '@/lib/queryClient';
import type { SearchPlace } from '@/lib/searchPlaces';
import type { Filters } from '@/lib/searchText';
import { runSearch, type SearchResult } from '@/lib/trailSearch';
import { useTrailCache } from '@/stores/trailCache';

const TYPING_WAIT_MS = 250;
const MINUTE_MS = 60_000;

const FAILED: SearchResult = {
  status: 'failed', place: null, nearMe: false, also: [], suggestions: [], preview: null,
  yours: [], best: null, known: [], more: [], mixed: false, named: [], notes: [], asked: {}, areaDown: false,
};

interface Options {
  /** A place tapped in the list. */
  picked?: SearchPlace;
  /** From the chips. A key that is there but undefined clears the typed word. */
  filters?: Filters;
  inTown?: boolean;
  /** A distance chip, in metres. */
  withinM?: number | null;
  /** Where the hiker is; undefined while that is still being checked. */
  near: [number, number] | null | undefined;
  /** The text was tapped or submitted, so there is no typing to wait for. */
  now?: boolean;
}

/** undefined and missing look the same in a query key, but not to `runSearch`. */
const filterKey = (filters: Filters | undefined, name: keyof Filters) =>
  filters && name in filters ? (filters[name] ?? 'none') : null;

/**
 * The search for what is in the field. While the next one loads, `result` is
 * still the last one. Each text, place, chip and position has its own answer,
 * so a slow one can't replace a newer one; it is also stopped.
 */
export function useTrailSearch(
  text: string,
  { picked, filters, inTown = false, withinM = null, near, now = false }: Options,
): { result: SearchResult | null; loading: boolean; retry: () => void } {
  const typed = text.trim();
  const ready = useTrailsReady();
  const wanted = useMemo(() => ({ typed, picked, filters, inTown, withinM }), [typed, picked, filters, inTown, withinM]);
  // Text, place and chips move together, so no search mixes an old text with new chips.
  const [asked, setAsked] = useState(now ? wanted : null);
  useEffect(() => {
    if (now) {
      setAsked(wanted);
      return;
    }
    const timer = setTimeout(() => setAsked(wanted), TYPING_WAIT_MS);
    return () => clearTimeout(timer);
  }, [wanted, now]);

  const query = useQuery(
    {
      queryKey: [
        'trailSearch', 'text', asked?.typed, asked?.picked?.id ?? null,
        filterKey(asked?.filters, 'feature'), filterKey(asked?.filters, 'effort'), filterKey(asked?.filters, 'shape'),
        asked?.inTown, asked?.withinM, near,
      ],
      queryFn: async ({ signal }) => {
        const { typed: words, ...options } = asked!;
        const trails = useTrailCache.getState().trails;
        const answer = await runSearch(words, { ...options, near: near ?? null, trails, signal });
        // Starts the check for a connection, which searches again once it's back.
        if (answer.status === 'offline') markOffline();
        return answer;
      },
      enabled: asked !== null && ready && near !== undefined,
      placeholderData: keepPreviousData,
      retry: false,
      // An answer that is missing something isn't kept.
      staleTime: ({ state: { data } }) => (data?.status === 'offline' || data?.status === 'failed' || data?.areaDown ? 0 : 5 * MINUTE_MS),
      gcTime: 5 * MINUTE_MS,
      refetchOnWindowFocus: false,
    },
    queryClient,
  );

  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  return {
    result: query.isError ? FAILED : (query.data ?? null),
    loading: asked !== wanted || near === undefined || !ready || query.isFetching,
    retry,
  };
}
