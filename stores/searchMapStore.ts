import { create } from 'zustand';

import type { MapCenter } from '@/lib/resultsMap';
import type { TrailHit } from '@/lib/trailSearchRules';

interface SearchMapState {
  /** The search screen's map is open each time Search opens. Closing it lasts for that visit. */
  open: boolean;
  /** What the map shows: the trails listed under it. */
  trails: TrailHit[];
  /** The place searched, or the hiker. */
  center: MapCenter | null;
  setOpen: (open: boolean) => void;
  /** Nothing to pin keeps the pins there are, so the map never goes blank while someone types. */
  show: (trails: TrailHit[], center: MapCenter | null) => void;
  /** The hiker is found, the trails aren't yet: the map can open there. */
  aim: (center: MapCenter) => void;
  /** Search just opened. */
  reset: () => void;
}

const START = { open: true, trails: [] as TrailHit[], center: null };

/** In memory only: the center can be the hiker's position. */
export const useSearchMap = create<SearchMapState>()((set) => ({
  ...START,
  setOpen: (open) => set({ open }),
  show: (trails, center) => {
    if (trails.some((trail) => trail.point)) set({ trails, center });
  },
  aim: (center) => set((was) => (was.trails.length > 0 ? was : { center })),
  reset: () => set(START),
}));
