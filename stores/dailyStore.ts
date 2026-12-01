import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import {
  applyFinish,
  emptyRecord,
  GAME_IDS,
  parseRecord,
  type GameDraft,
  type GameId,
  type GameRecord,
  type ScoreMode,
} from '@/lib/daily/record';

interface DailyState {
  games: Record<GameId, GameRecord>;
  finish: (id: GameId, date: string, score: number, mode: ScoreMode) => void;
  setDraft: (id: GameId, draft: GameDraft | null) => void;
}

function emptyGames(): Record<GameId, GameRecord> {
  return { switchback: emptyRecord(), pace: emptyRecord(), peakline: emptyRecord() };
}

function parseGames(raw: unknown): Record<GameId, GameRecord> {
  const games = emptyGames();
  if (!raw || typeof raw !== 'object') return games;
  const record = raw as Record<string, unknown>;
  for (const id of GAME_IDS) games[id] = parseRecord(record[id]);
  return games;
}

/** All three prototypes. On this phone only. No shared board. */
export const useDailyStore = create<DailyState>()(
  persist(
    (set) => ({
      games: emptyGames(),
      finish: (id, date, score, mode) =>
        set((state) => ({ games: { ...state.games, [id]: applyFinish(state.games[id], date, score, mode) } })),
      setDraft: (id, draft) =>
        set((state) => {
          if (draft == null && state.games[id].draft == null) return state;
          return { games: { ...state.games, [id]: { ...state.games[id], draft } } };
        }),
    }),
    {
      name: 'apex-daily',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ games: state.games }),
      merge: (persisted, current) => {
        const saved = persisted && typeof persisted === 'object' ? (persisted as { games?: unknown }).games : undefined;
        return { ...current, games: parseGames(saved) };
      },
    },
  ),
);

export function useDailyHydrated(): boolean {
  const [done, setDone] = useState(() => useDailyStore.persist.hasHydrated());
  useEffect(() => {
    if (done) return;
    const off = useDailyStore.persist.onFinishHydration(() => setDone(true));
    if (useDailyStore.persist.hasHydrated()) setDone(true);
    return off;
  }, [done]);
  return done;
}
