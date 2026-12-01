import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { applySolve, emptyRidge, parseRidge, type RidgeDraft, type RidgeRecord } from '@/lib/ridge/stats';

interface RidgeState extends RidgeRecord {
  recordSolve: (date: string, seconds: number) => void;
  setDraft: (draft: RidgeDraft | null) => void;
}

/**
 * Today's route, the streak, and the best time. On this phone only.
 * There is no board of other people's times.
 */
export const useRidgeStore = create<RidgeState>()(
  persist(
    (set) => ({
      ...emptyRidge(),
      recordSolve: (date, seconds) => set((state) => applySolve(state, date, seconds)),
      setDraft: (draft) =>
        set((state) => {
          if (draft == null && state.draft == null) return state;
          return { draft };
        }),
    }),
    {
      name: 'apex-ridge',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        currentStreak: state.currentStreak,
        maxStreak: state.maxStreak,
        lastSolved: state.lastSolved,
        solved: state.solved,
        days: state.days,
        draft: state.draft,
      }),
      merge: (persisted, current) => ({ ...current, ...parseRidge(persisted) }),
    },
  ),
);

/** True once the saved streak has loaded, so a solve cannot overwrite it. */
export function useRidgeHydrated(): boolean {
  const [done, setDone] = useState(() => useRidgeStore.persist.hasHydrated());
  useEffect(() => {
    if (done) return;
    const off = useRidgeStore.persist.onFinishHydration(() => setDone(true));
    if (useRidgeStore.persist.hasHydrated()) setDone(true);
    return off;
  }, [done]);
  return done;
}
