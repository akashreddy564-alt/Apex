import { create } from 'zustand';

import type { TrailHit } from '@/lib/trailSearchRules';

type Point = [number, number];

interface SearchMapState {
  /** The search screen's map is open each time Search opens. Closing it lasts for that visit. */
  open: boolean;
  /** What the map shows: the trails listed under it. */
  trails: TrailHit[];
  /** The place searched, or the hiker. */
  center: Point | null;
  setOpen: (open: boolean) => void;
  /** Nothing to pin keeps the pins there are, so the map never goes blank while someone types. */
  show: (trails: TrailHit[], center: Point | null) => void;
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
  reset: () => set(START),
}));
