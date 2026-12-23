import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { useAuth } from '@/hooks/useAuth';
import { mapSuggestion, visibleSuggestions, type Suggestion } from '@/lib/peopleYouMayKnowRules';
import { supabase } from '@/lib/supabase';

/** The most dismissals kept; the oldest drop off so someone can come back eventually. */
const KEEP = 200;

/** Dismissed on this phone, kept across launches so the same faces don't return. */
const useDismissed = create<{ ids: string[]; add: (id: string) => void }>()(
  persist(
    (set) => ({
      ids: [],
      add: (id) => set((s) => ({ ids: [...s.ids.filter((x) => x !== id), id].slice(-KEEP) })),
    }),
    {
      name: 'apex-pymk-dismissed',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      merge: (persisted, current) => {
        const raw = (persisted as { ids?: unknown } | null)?.ids;
        const ids = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string').slice(-KEEP) : [];
        return { ...current, ids };
      },
    },
  ),
);

function rows(data: unknown): Suggestion[] {
  if (!Array.isArray(data)) return [];
  return data.map((row) => mapSuggestion(row as Record<string, unknown>)).filter((s): s is Suggestion => s !== null);
}

/**
 * People you may know: 054's discover_people, which always has someone
 * (invites, follows, groups, then popular hikers). Before 054 it falls back
 * to 041. Any other error reads as none, so the section shows its invite.
 */
export function usePeopleYouMayKnow(maxRows = 20) {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const dismissedIds = useDismissed((s) => s.ids);
  const add = useDismissed((s) => s.add);
  const query = useQuery({
    queryKey: ['peopleYouMayKnow', uid, maxRows],
    enabled: uid !== null && supabase !== null,
    staleTime: 10 * 60 * 1000,
    queryFn: async (): Promise<Suggestion[]> => {
      if (!supabase) return [];
      const next = await supabase.rpc('discover_people', { max_rows: maxRows });
      if (!next.error) return rows(next.data);
      if (next.error.code !== 'PGRST202' && next.error.code !== '42883') return [];
      const old = await supabase.rpc('people_you_may_know', { max_rows: Math.min(maxRows, 15) });
      return old.error ? [] : rows(old.data);
    },
  });
  const dismiss = useCallback((id: string) => add(id), [add]);
  return {
    people: visibleSuggestions(query.data ?? [], new Set(dismissedIds)),
    loading: query.isLoading,
    dismiss,
  };
}
