import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

export interface HikerStats {
  hikers: number;
  distanceKm: number | null;
  gainM: number | null;
  seconds: number | null;
}

/** Other Apex hikers' typical numbers here; nothing until 5+ have hiked it (046). */
export function useHikerStats(trailId: string) {
  return useQuery({
    queryKey: ['trailHikerStats', trailId],
    enabled: supabase !== null,
    staleTime: 30 * 60_000,
    queryFn: async (): Promise<HikerStats | null> => {
      const { data, error } = await supabase!.rpc('trail_hiker_stats', { trail: trailId });
      // Before 046 the function doesn't exist: the row just doesn't show.
      if (error) return null;
      const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;
      if (!row) return null;
      const num = (value: unknown) => (value == null ? null : Number.isFinite(Number(value)) ? Number(value) : null);
      return { hikers: Number(row.hikers) || 0, distanceKm: num(row.distance_km), gainM: num(row.elevation_gain_m), seconds: num(row.duration_seconds) };
    },
  });
}
