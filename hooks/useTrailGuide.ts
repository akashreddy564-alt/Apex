import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { useTrailSights } from '@/hooks/useTrailSights';
import type { PersistedHike } from '@/lib/activeHike';
import { isCatalogTrail } from '@/lib/catalog';
import { canSaveMaps } from '@/lib/offlineMapFiles';
import { guideView, type GuideRoute, type GuideView } from '@/lib/trailGuide';
import { currentGuide, startGuide, stopGuide, subscribeGuide } from '@/lib/trailGuideRunner';
import { isParkNetwork, isPartLoop, planTrail } from '@/lib/trailPlan';
import { useOfflineMaps } from '@/stores/offlineMapsStore';
import { useSettings } from '@/stores/settingsStore';
import type { Trail } from '@/types/trail';

const MAP_RETRY_MS = 2 * 60_000;

/** Whether a trail's line is the whole walk, so being off it means something. */
export function canGuide(trail: Trail | null): trail is Trail {
  return trail !== null && (trail.path?.coordinates?.length ?? 0) >= 2 && !isParkNetwork(trail) && !isPartLoop(trail);
}

/**
 * Starts and stops the guide for the hike being recorded, and says how it's
 * going. The guide itself runs off the recorder (lib/trailGuideRunner), so it
 * carries on when this screen isn't showing. Null when it's off or can't help.
 */
export function useTrailGuide(session: PersistedHike | null, hydrated: boolean, trail: Trail | null): (GuideView & { muted: boolean }) | null {
  const on = useSettings((s) => s.trailGuide);
  const guided = on && session !== null && canGuide(trail) ? trail : null;
  const sights = useTrailSights(guided?.id ?? '', guided !== null && isCatalogTrail(guided)).data;
  const route = useMemo<GuideRoute | null>(
    () =>
      guided
        ? {
            trailId: guided.id,
            name: guided.name,
            path: guided.path.coordinates.map((p): [number, number] => [p[0], p[1]]),
            profile: guided.elevation_profile,
            loop: planTrail(guided)?.shape === 'loop',
            stops: (sights ?? []).map((s) => ({ name: s.name, atM: s.atM })),
          }
        : null,
    [guided, sights],
  );
  const startedAt = session?.startedAt ?? null;
  useEffect(() => {
    // Until the saved hike has been read, "no hike" isn't known yet.
    if (!hydrated) return;
    if (route && startedAt !== null) void startGuide(startedAt, route, session?.points ?? []);
    // A hike whose trail is still being read keeps its guide.
    else if (!on || startedAt === null || trail !== null) void stopGuide();
    // The points so far only matter when the guide starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, on, route, startedAt, trail]);

  // The map comes down while there's still signal at the trailhead, and goes when the hike ends.
  // Tried again while recording: a trailhead often has no signal, and the road up to the pass may.
  useEffect(() => {
    if (!hydrated || !canSaveMaps) return;
    const sync = () => {
      // Before the list of maps is read, a map the hiker saved would look like none.
      if (!useOfflineMaps.persist.hasHydrated()) return;
      if (startedAt === null) useOfflineMaps.getState().dropHikeMaps();
      else if (guided) void useOfflineMaps.getState().save(guided, true);
    };
    sync();
    const stop = useOfflineMaps.persist.onFinishHydration(sync);
    const again = startedAt !== null && guided ? setInterval(sync, MAP_RETRY_MS) : null;
    return () => {
      stop();
      if (again) clearInterval(again);
    };
  }, [guided, hydrated, startedAt]);

  const guide = useSyncExternalStore(subscribeGuide, currentGuide, currentGuide);
  return useMemo(
    () => (guide && route && guide.startedAt === startedAt && guide.route.trailId === route.trailId ? { ...guideView(guide.route, guide.state), muted: guide.muted === true } : null),
    [guide, route, startedAt],
  );
}
