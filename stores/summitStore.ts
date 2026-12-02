import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { MAX_GUESSES } from '@/lib/summit';

interface SummitState {
  /** Day ("YYYY-MM-DD") -> place ids guessed, in order. On this phone. */
  games: Record<string, string[]>;
  /** Days whose result was shared with friends. */
  shared: Record<string, true>;
  /**
   * Day -> the answer that day, saved with the first guess. History and the
   * streak read this, so changing the landmark list never rewrites a past day.
   */
  answers: Record<string, string>;
  guess: (day: string, placeId: string, answerId: string) => void;
  markShared: (day: string) => void;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function clean(raw: unknown): Pick<SummitState, 'games' | 'shared' | 'answers'> {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const games: Record<string, string[]> = {};
  const shared: Record<string, true> = {};
  const answers: Record<string, string> = {};
  if (r.answers && typeof r.answers === 'object') {
    for (const [k, v] of Object.entries(r.answers as Record<string, unknown>)) if (DAY.test(k) && typeof v === 'string') answers[k] = v;
  }
  if (r.games && typeof r.games === 'object') {
    for (const [k, v] of Object.entries(r.games as Record<string, unknown>)) {
      if (DAY.test(k) && Array.isArray(v)) games[k] = v.filter((x): x is string => typeof x === 'string').slice(0, MAX_GUESSES);
    }
  }
  if (r.shared && typeof r.shared === 'object') {
    for (const k of Object.keys(r.shared as Record<string, unknown>)) if (DAY.test(k)) shared[k] = true;
  }
  return { games, shared, answers };
}

/** Summit history: each day's guesses. Wins, the streak and the score are worked out from it. */
export const useSummit = create<SummitState>()(
  persist(
    (set) => ({
      games: {},
      shared: {},
      answers: {},
      guess: (day, placeId, answerId) =>
        set((s) => {
          const prev = s.games[day] ?? [];
          if (prev.includes(placeId) || prev.length >= MAX_GUESSES) return s;
          const answers = s.answers[day] ? s.answers : { ...s.answers, [day]: answerId };
          return { games: { ...s.games, [day]: [...prev, placeId] }, answers };
        }),
      markShared: (day) => set((s) => ({ shared: { ...s.shared, [day]: true } })),
    }),
    {
      name: 'apex-summit',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ games: s.games, shared: s.shared, answers: s.answers }),
      merge: (persisted, current) => ({ ...current, ...clean(persisted) }),
    },
  ),
);
