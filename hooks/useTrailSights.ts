import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';
import { trailSights, type TrailSight } from '@/lib/trailSights';

/** Named summits, waterfalls and lakes along a catalog trail (059). */
export function useTrailSights(trailId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['trailSights', trailId],
    enabled: enabled && supabase !== null,
    staleTime: 24 * 60 * 60_000,
    queryFn: async (): Promise<TrailSight[]> => {
      const { data, error } = await supabase!.rpc('trail_sights', { trail: trailId });
      // Before 059 the function doesn't exist: the list just doesn't show.
      return error ? [] : trailSights(data);
    },
  });
}
