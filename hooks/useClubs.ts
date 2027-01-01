import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/hooks/useAuth';
import type { MyClubs } from '@/lib/clubs/club';
import { clubCall } from '@/lib/clubsApi';

const ROOT = 'clubs';

/**
 * Something members-only. Kept in memory for the signed-in person alone, never
 * written to the phone (EPHEMERAL in lib/queryClient.ts), and asked for again
 * whenever the screen or the app comes back, so leaving or being removed shows
 * at once. If asking fails, what was there before is taken down too.
 */
export function useClubData<T>(name: string, args: Record<string, unknown> = {}, enabled = true) {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const on = enabled && uid !== null;
  const client = useQueryClient();
  const query = useQuery({
    queryKey: [ROOT, uid, name, args],
    queryFn: () => clubCall<T>(name, args),
    enabled: on,
    staleTime: 0,
    gcTime: 60_000,
    retry: false,
    // Ask even when the phone thinks it's offline: waiting would leave old club pages up.
    networkMode: 'always',
  });
  const { refetch } = query;
  const gone = query.isSuccess && query.data === null;
  useEffect(() => {
    // No longer theirs to see, so neither is what they opened from here.
    if (gone) client.removeQueries({ queryKey: [ROOT], type: 'inactive' });
  }, [client, gone]);
  useFocusEffect(
    useCallback(() => {
      if (on) void refetch();
    }, [on, refetch]),
  );
  useEffect(() => {
    if (!on) return;
    const sub = AppState.addEventListener('change', (state) => state === 'active' && void refetch());
    return () => sub.remove();
  }, [on, refetch]);
  const error = query.error ? query.error.message : null;
  return { data: error ? undefined : query.data, loading: on && query.data === undefined && !error, error, refetch, refreshing: query.isRefetching };
}

/** Null while clubs are switched off, or before the database has them: then nothing about clubs shows. */
export function useMyClubs() {
  return useClubData<MyClubs | null>('my_clubs');
}

/** A change, sent now or not at all. Afterwards everything about clubs is asked for again. */
export function useClubAction() {
  const client = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const going = useRef(false);
  const run = useCallback(
    async (name: string, args: Record<string, unknown>, key: string = name): Promise<boolean> => {
      if (going.current) return false;
      going.current = true;
      setBusy(key);
      setError(null);
      try {
        await clubCall(name, args);
        // Pages not on screen are dropped, not kept to flash up old answers later.
        client.removeQueries({ queryKey: [ROOT], type: 'inactive' });
        await client.invalidateQueries({ queryKey: [ROOT] });
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
        return false;
      } finally {
        going.current = false;
        setBusy(null);
      }
    },
    [client],
  );
  return { run, busy, error, setError };
}
