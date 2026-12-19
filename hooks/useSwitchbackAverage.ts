import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/hooks/useAuth';
import { apiError } from '@/lib/apiError';
import { supabase } from '@/lib/supabase';
import { parseAverage } from '@/lib/trailwords/result';

/**
 * The day's average Switchback time in seconds, once you've solved it. Asking
 * also saves your time (privately; the first one sticks), so a finish made
 * offline still counts when you come back. Null when signed out, offline, or
 * while you're the only one who has finished.
 */
export function useSwitchbackAverage(day: string, solvedSeconds: number | null): number | null {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const query = useQuery({
    queryKey: ['switchbackAverage', day, uid],
    queryFn: async () => {
      if (!supabase) return null;
      const { data, error } = await supabase.rpc('switchback_finish', {
        day,
        secs: Math.min(86_400, Math.max(1, Math.round(solvedSeconds ?? 1))),
      });
      if (error) throw apiError(error);
      return parseAverage(data);
    },
    enabled: uid !== null && solvedSeconds !== null,
    staleTime: 60_000,
  });
  return solvedSeconds === null ? null : (query.data ?? null);
}
