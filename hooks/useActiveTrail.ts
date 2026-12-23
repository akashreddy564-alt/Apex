import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo } from 'react';

import { ensureTrail } from '@/lib/catalogRemote';
import { useTrailCache } from '@/stores/trailCache';
import type { Trail } from '@/types/trail';

const KEY = 'apex-active-trail';

/**
 * The trail being hiked. Opening the app again drops catalog trails you haven't
 * logged (lib/catalogMerge), which would lose this one mid-hike: a copy stays on
 * the phone while you're on it, so it comes back with no signal.
 */
export function useActiveTrail(trailId: string | null, hydrated: boolean): Trail | null {
  const trails = useTrailCache((s) => s.trails);
  const trail = useMemo(() => trails.find((t) => t.id === trailId) ?? null, [trails, trailId]);

  useEffect(() => {
    // Until the saved hike has been read, "no hike" isn't known yet.
    if (!hydrated) return;
    if (trailId === null) {
      void AsyncStorage.removeItem(KEY).catch(() => undefined);
      return;
    }
    if (trail) {
      void AsyncStorage.setItem(KEY, JSON.stringify(trail)).catch(() => undefined);
      return;
    }
    let live = true;
    void (async () => {
      const raw = await AsyncStorage.getItem(KEY).catch(() => null);
      const saved = raw ? (JSON.parse(raw) as Trail) : null;
      if (!live) return;
      if (saved?.id === trailId) useTrailCache.getState().rememberTrails([saved]);
      else await ensureTrail(trailId);
    })().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [trailId, trail, hydrated]);

  return trail;
}
