import { useQuery } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { useAuth } from '@/hooks/useAuth';
import { mapSuggestion, visibleSuggestions, type Suggestion } from '@/lib/peopleYouMayKnowRules';
import { supabase } from '@/lib/supabase';

// Dismissed for this run of the app, so the row doesn't refill with the same face.
const dismissed = new Set<string>();

/** People you may know (041). Any error reads as none, so the row simply hides. */
export function usePeopleYouMayKnow(maxRows = 15) {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const [, bump] = useState(0);
  const query = useQuery({
    queryKey: ['peopleYouMayKnow', uid, maxRows],
    enabled: uid !== null && supabase !== null,
    staleTime: 10 * 60 * 1000,
    queryFn: async (): Promise<Suggestion[]> => {
      if (!supabase) return [];
      const { data, error } = await supabase.rpc('people_you_may_know', { max_rows: maxRows });
      if (error || !Array.isArray(data)) return [];
      return data.map((row) => mapSuggestion(row as Record<string, unknown>)).filter((s): s is Suggestion => s !== null);
    },
  });
  const dismiss = useCallback((id: string) => {
    dismissed.add(id);
    bump((n) => n + 1);
  }, []);
  return { people: visibleSuggestions(query.data ?? [], dismissed), dismiss };
}
