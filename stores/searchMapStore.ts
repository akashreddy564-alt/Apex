import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface SearchMapState {
  /** The results map opens by itself until the hiker closes it; then it stays closed until they open it again. */
  open: boolean;
  setOpen: (open: boolean) => void;
}

export const useSearchMap = create<SearchMapState>()(
  persist(
    (set) => ({ open: true, setOpen: (open) => set({ open }) }),
    {
      name: 'apex-search-map',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      merge: (persisted, current) => ({ ...current, open: (persisted as { open?: unknown } | null)?.open !== false }),
    },
  ),
);
