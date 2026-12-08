import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Alert } from 'react-native';

import { useAuth } from '@/hooks/useAuth';
import { apiError } from '@/lib/apiError';
import { supabase } from '@/lib/supabase';

/** Someone who ranked a trail: a friend, or someone you follow. */
export interface PersonRanking {
  personId: string;
  username: string;
  displayName: string | null;
  bucket: 'loved' | 'fine' | 'disliked';
  score: number;
  difficulty: number | null;
  isFriend: boolean;
}

export interface FollowCounts {
  followers: number;
  following: number;
  iFollow: boolean;
  followsMe: boolean;
}

export interface FollowPerson {
  id: string;
  username: string;
  displayName: string | null;
  iFollow: boolean;
}

export type FollowKind = 'followers' | 'following';

const num = (value: unknown) => (typeof value === 'number' ? value : Number(value) || 0);

/** Friends' and followed people's rankings of one trail (migration 024). Empty signed out. */
export function useTrailPeopleRankings(trailId: string) {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const query = useQuery({
    queryKey: ['trailPeopleRankings', uid, trailId],
    enabled: uid !== null && supabase !== null && trailId !== '',
    queryFn: async (): Promise<PersonRanking[]> => {
      const { data, error } = await supabase!.rpc('trail_people_rankings', { trail: trailId });
      if (error) throw error;
      return (Array.isArray(data) ? data : []).flatMap((row: Record<string, unknown>) => {
        const bucket = row.bucket;
        if (bucket !== 'loved' && bucket !== 'fine' && bucket !== 'disliked') return [];
        return [
          {
            personId: String(row.person_id),
            username: String(row.username ?? ''),
            displayName: typeof row.display_name === 'string' ? row.display_name : null,
            bucket,
            score: num(row.score),
            difficulty: typeof row.difficulty === 'number' ? row.difficulty : null,
            isFriend: row.is_friend === true,
          },
        ];
      });
    },
  });
  return { people: query.data ?? [], loading: uid !== null && query.isPending };
}

/** Followers and following counts for a person, and whether you follow them. */
export function useFollowCounts(personId: string | null) {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const query = useQuery({
    queryKey: ['followCounts', uid, personId],
    enabled: uid !== null && supabase !== null && personId != null,
    // Counts move when anyone follows: always check again when a page shows them.
    staleTime: 0,
    queryFn: async (): Promise<FollowCounts> => {
      const { data, error } = await supabase!.rpc('follow_counts', { person: personId });
      if (error) throw error;
      const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;
      return {
        followers: num(row?.followers),
        following: num(row?.following),
        iFollow: row?.i_follow === true,
        followsMe: row?.follows_me === true,
      };
    },
  });
  useRefetchOnFocus(query.refetch, query.isFetching);
  return { counts: query.data ?? null, loading: uid !== null && query.isPending };
}

/** Fetches again each time the screen comes back into view (the first view already fetches). */
function useRefetchOnFocus(refetch: () => unknown, fetching: boolean) {
  const seen = useRef(false);
  const latest = useRef({ refetch, fetching });
  latest.current = { refetch, fetching };
  useFocusEffect(
    useCallback(() => {
      if (seen.current && !latest.current.fetching) void latest.current.refetch();
      seen.current = true;
    }, []),
  );
}

/** The people who follow `personId`, or whom they follow. */
export function useFollowList(personId: string, kind: FollowKind) {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const query = useQuery({
    queryKey: ['followList', uid, personId, kind],
    enabled: uid !== null && supabase !== null,
    staleTime: 0,
    queryFn: async (): Promise<FollowPerson[]> => {
      const { data, error } = await supabase!.rpc('follow_list', { person: personId, kind, max_rows: 200 });
      if (error) throw error;
      return (Array.isArray(data) ? data : []).map((row: Record<string, unknown>) => ({
        id: String(row.id),
        username: String(row.username ?? ''),
        displayName: typeof row.display_name === 'string' ? row.display_name : null,
        iFollow: row.i_follow === true,
      }));
    },
  });
  useRefetchOnFocus(query.refetch, query.isFetching);
  return { people: query.data ?? [], loading: uid !== null && query.isPending, refetch: query.refetch };
}

/** The people you follow: a set of ids for Follow buttons, and the list. */
export function useMyFollowing() {
  const { session } = useAuth();
  const uid = session?.user.id ?? '';
  const { people, loading, refetch } = useFollowList(uid, 'following');
  return { people: uid ? people : [], ids: new Set(people.map((p) => p.id)), loading, refetch };
}

type CountsSnapshot = [readonly unknown[], FollowCounts | undefined][];

/**
 * Moves the numbers the moment you tap: their followers and your following
 * go up or down by one, and the button flips. The server's answer replaces
 * them right after. Returns what to put back if the server says no.
 */
function bumpCounts(queryClient: QueryClient, uid: string | null, personId: string, follow: boolean): CountsSnapshot {
  const snapshot = queryClient.getQueriesData<FollowCounts>({ queryKey: ['followCounts'] });
  const step = follow ? 1 : -1;
  for (const [key, counts] of snapshot) {
    if (!counts) continue;
    const [, viewer, person] = key as [string, string | null, string | null];
    if (viewer !== uid) continue;
    let next = counts;
    if (person === personId && counts.iFollow !== follow) {
      next = { ...next, followers: Math.max(0, next.followers + step), iFollow: follow };
    }
    if (person === uid && uid !== personId) {
      next = { ...next, following: Math.max(0, next.following + step) };
    }
    if (next !== counts) queryClient.setQueryData(key, next);
  }
  return snapshot;
}

/** Follow or unfollow someone; counts move at once, then counts, lists and the feed refresh. */
export function useFollowToggle() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  return useMutation({
    mutationFn: async ({ personId, follow }: { personId: string; follow: boolean }) => {
      if (!supabase) return;
      const { error } = await supabase.rpc(follow ? 'follow_person' : 'unfollow_person', { person: personId });
      if (error) throw error;
    },
    onMutate: async ({ personId, follow }) => {
      await queryClient.cancelQueries({ queryKey: ['followCounts'] });
      return { snapshot: bumpCounts(queryClient, uid, personId, follow) };
    },
    // Returned, so the button stays on its new state until the counts have refreshed.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['followCounts'] }),
        queryClient.invalidateQueries({ queryKey: ['followList'] }),
        queryClient.invalidateQueries({ queryKey: ['feed'] }),
        queryClient.invalidateQueries({ queryKey: ['trailPeopleRankings'] }),
        // Following shows their list and puts them on your boards (040).
        queryClient.invalidateQueries({ queryKey: ['personRankings'] }),
        queryClient.invalidateQueries({ queryKey: ['tasteMatch'] }),
        queryClient.invalidateQueries({ queryKey: ['trailBoard'] }),
        queryClient.invalidateQueries({ queryKey: ['friendBoard'] }),
        queryClient.invalidateQueries({ queryKey: ['gamePosts'] }),
      ]),
    onError: (error, _vars, context) => {
      for (const [key, counts] of context?.snapshot ?? []) queryClient.setQueryData(key, counts);
      Alert.alert('Couldn’t update', apiError(error).message);
    },
  });
}
