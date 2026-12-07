import { useQuery } from '@tanstack/react-query';
import * as Application from 'expo-application';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { supabase } from '@/lib/supabase';
import { needsUpdate } from '@/lib/updateGate';

/**
 * True when this build is older than the oldest one allowed in (042). Checked on
 * launch and whenever the app comes back. Offline or any error lets people in.
 */
export function useUpdateRequired(): boolean {
  const native = Platform.OS === 'ios' || Platform.OS === 'android';
  const query = useQuery({
    queryKey: ['appMinBuild', Platform.OS],
    enabled: native && supabase !== null,
    staleTime: 5 * 60 * 1000,
    // Not saved between launches (EPHEMERAL in queryClient): a stale "blocked" never outlives a fix.
    queryFn: async (): Promise<number> => {
      if (!supabase) return 0;
      const { data, error } = await supabase
        .from('app_min_build')
        .select('min_build')
        .eq('platform', Platform.OS)
        .maybeSingle();
      if (error || !data) return 0;
      return Number(data.min_build) || 0;
    },
  });
  const { refetch } = query;
  useEffect(() => {
    if (!native) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refetch();
    });
    return () => sub.remove();
  }, [native, refetch]);
  return native && needsUpdate(Application.nativeBuildVersion, query.data);
}
