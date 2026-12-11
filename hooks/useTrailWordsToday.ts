import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useToday } from '@/hooks/useDaily';
import { useMyProfile } from '@/hooks/useProfile';
import { fetchDayResults, fetchFollowedStreaks, rankBySeconds, shareTrailWords } from '@/lib/dailyShare';

const key = (day: string, uid: string | null) => ['daily-results', 'trailwords', day, uid] as const;

/** Today's shared Trail Words times (yours and friends'), and sharing your own. */
export function useTrailWordsToday() {
  const day = useToday();
  const { uid } = useMyProfile();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key(day, uid),
    queryFn: () => fetchDayResults('trailwords', day),
    enabled: uid !== null,
    staleTime: 60_000,
  });
  const results = rankBySeconds(query.data ?? []);
  const share = useCallback(
    async (seconds: number, streak?: number) => {
      if (!uid) throw new Error('Sign in to share to your feed.');
      await shareTrailWords(uid, day, seconds, streak);
      void client.invalidateQueries({ queryKey: ['gamePosts'] });
      await client.invalidateQueries({ queryKey: key(day, uid) });
    },
    [client, day, uid],
  );
  return { day, signedIn: uid !== null, results, shared: results.some((row) => row.isMe), share, loading: query.isPending };
}

/** Live Switchback streaks (2+) of the people you follow, for the friends row. */
export function useFollowedStreaks(): Map<string, number> {
  const day = useToday();
  const { uid } = useMyProfile();
  const query = useQuery({
    queryKey: ['followed-streaks', day, uid],
    queryFn: () => fetchFollowedStreaks(day),
    enabled: uid !== null,
    staleTime: 5 * 60_000,
  });
  return query.data ?? EMPTY;
}

const EMPTY = new Map<string, number>();
