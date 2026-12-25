import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { GEORGIA_IDS, type GeorgiaList } from '@/lib/georgiaList';

interface GeorgiaState {
  /** A list from hikeapex.com/georgia, waiting to be added. Kept through setup and sign-in. */
  list: GeorgiaList | null;
  /** The list's token, until the server has counted that it reached an account. */
  claim: string | null;
  remember: (list: GeorgiaList) => void;
  clearList: () => void;
  clearClaim: () => void;
}

const known = new Set(Object.values(GEORGIA_IDS));
const ids = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string' && known.has(id)) : []);

function parseList(raw: unknown): GeorgiaList | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const ranked = ids(row.ranked);
  if (ranked.length === 0) return null;
  return { ranked, rest: ids(row.rest), token: typeof row.token === 'string' ? row.token : null };
}

export const useGeorgia = create<GeorgiaState>()(
  persist(
    (set) => ({
      list: null,
      claim: null,
      remember: (list) => set((s) => ({ list, claim: list.token ?? s.claim })),
      clearList: () => set({ list: null }),
      clearClaim: () => set({ claim: null }),
    }),
    {
      name: 'apex-georgia',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ list: s.list, claim: s.claim }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Record<string, unknown>;
        // A link that opened the app can land before this loads: it wins.
        return {
          ...current,
          list: current.list ?? parseList(p.list),
          claim: current.claim ?? (typeof p.claim === 'string' ? p.claim : null),
        };
      },
    },
  ),
);
