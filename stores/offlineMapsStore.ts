import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMemo } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { isCatalogTrail } from '@/lib/catalog';
import { deleteAllMaps, deleteMap, downloadMap, hasMap, SaveStopped } from '@/lib/offlineMapFiles';
import { useTrailCache } from '@/stores/trailCache';
import type { Trail } from '@/types/trail';

export interface OfflineMap {
  trailId: string;
  /** The whole trail, so its page opens with no signal: the trail list keeps only some of them between launches. */
  trail: Trail;
  bytes: number;
  savedAt: string;
  /** Saved by itself for the hike being recorded, so it goes when that hike ends. */
  forHike?: boolean;
}

export interface MapSave {
  done: number;
  total: number;
  failed?: boolean;
  forHike?: boolean;
}

interface OfflineMapsState {
  maps: OfflineMap[];
  /** Saves under way, or that failed, by trail. In memory only. */
  saving: Record<string, MapSave>;
  save: (trail: Trail, forHike?: boolean) => Promise<void>;
  /** Stops a save, or deletes a saved map. */
  remove: (trailId: string) => void;
  /** The hike is over: maps the hiker didn't save themselves go. */
  dropHikeMaps: () => void;
  /** The account was deleted: every map goes, and any save under way stops. */
  clearAll: () => void;
}

/** Trails whose map works with no signal. The pictures are files (lib/offlineMapFiles.ts); this is the list of them. */
export const useOfflineMaps = create<OfflineMapsState>()(
  persist(
    (set, get) => {
      const report = (trailId: string, save: MapSave | null) =>
        set((state) => {
          const saving = { ...state.saving };
          if (save) saving[trailId] = save;
          else delete saving[trailId];
          return { saving };
        });
      return {
        maps: [],
        saving: {},
        save: async (trail, forHike = false) => {
          // A hiker's own trail can be taken back from the friends who see it; a copy here would outlive that.
          if (!isCatalogTrail(trail)) return;
          const { id, path } = trail;
          const kept = get().maps.find((map) => map.trailId === id);
          if (kept && (forHike || kept.forHike) && hasMap(id)) {
            // Already here for the hike, and now the hiker wants to keep it.
            if (!forHike) set((state) => ({ maps: state.maps.map((map) => (map.trailId === id ? { ...map, forHike: false } : map)) }));
            return;
          }
          const running = get().saving[id];
          if (running && !running.failed) {
            // Coming down for the hike, and now the hiker wants to keep it.
            if (!forHike && running.forHike) report(id, { ...running, forHike: false });
            return;
          }
          // A map the hiker saved stays theirs, even when a hike has to fetch it again.
          report(id, { done: 0, total: 0, forHike: forHike && !(kept && !kept.forHike) && !(running && !running.forHike) });
          const mine = () => get().saving[id] !== undefined;
          try {
            const bytes = await downloadMap(id, path.coordinates, (done, total) => {
              if (mine()) report(id, { done, total, forHike: get().saving[id]?.forHike });
            }, () => !mine());
            if (!mine()) throw new SaveStopped();
            set((state) => {
              const before = state.maps.find((map) => map.trailId === id);
              const auto = state.saving[id]?.forHike === true && !(before && !before.forHike);
              return { maps: [{ trailId: id, trail, bytes, savedAt: new Date().toISOString(), forHike: auto }, ...state.maps.filter((map) => map.trailId !== id)] };
            });
            report(id, null);
          } catch (error) {
            // Stopped by the hiker: what came down so far goes too.
            if (error instanceof SaveStopped || !mine()) deleteMap(id);
            else report(id, { ...(get().saving[id] ?? { done: 0, total: 0, forHike }), failed: true });
          }
        },
        remove: (trailId) => {
          report(trailId, null);
          set((state) => ({ maps: state.maps.filter((map) => map.trailId !== trailId) }));
          deleteMap(trailId);
        },
        dropHikeMaps: () => {
          const { maps, saving, remove } = get();
          for (const map of maps) if (map.forHike) remove(map.trailId);
          for (const [id, save] of Object.entries(saving)) if (save.forHike && !maps.some((map) => map.trailId === id)) remove(id);
        },
        clearAll: () => {
          set({ maps: [], saving: {} });
          deleteAllMaps();
        },
      };
    },
    {
      name: 'apex-offline-maps',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ maps: state.maps }),
    },
  ),
);

/** True when the trail's map is on this phone: on the list, and its files still there. */
export function useHasOfflineMap(trailId: string): boolean {
  const listed = useOfflineMaps((s) => s.maps.some((map) => map.trailId === trailId));
  return useMemo(() => listed && hasMap(trailId), [listed, trailId]);
}

/**
 * Puts the trails with a saved map back in the trail list, which drops trails
 * nobody logged each time the app starts. Both lists load from the phone at
 * their own pace, so this runs after each. Returns how to stop.
 */
export function keepOfflineTrails(): () => void {
  const restore = () => {
    if (!useOfflineMaps.persist.hasHydrated() || !useTrailCache.persist.hasHydrated()) return;
    const { getTrail, rememberTrails } = useTrailCache.getState();
    rememberTrails(useOfflineMaps.getState().maps.map((map) => map.trail).filter((trail) => trail && isCatalogTrail(trail) && !getTrail(trail.id)));
  };
  restore();
  const stops = [useOfflineMaps.persist.onFinishHydration(restore), useTrailCache.persist.onFinishHydration(restore)];
  return () => stops.forEach((stop) => stop());
}
