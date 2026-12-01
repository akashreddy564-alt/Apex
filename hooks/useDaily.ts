import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { dateKey } from '@/lib/daily/date';
import { visibleStreak, type GameDraft, type GameId, type ScoreMode } from '@/lib/daily/record';
import { useDailyHydrated, useDailyStore } from '@/stores/dailyStore';

export function useToday(): string {
  const [today, setToday] = useState(() => dateKey(new Date()));
  useFocusEffect(useCallback(() => setToday(dateKey(new Date())), []));
  return today;
}

/** One prototype's streak, best score, and draft. The puzzle itself stays in its own hook. */
export function useDailyGame(id: GameId) {
  const ready = useDailyHydrated();
  const today = useToday();
  const record = useDailyStore((state) => state.games[id]);
  const finishGame = useDailyStore((state) => state.finish);
  const setDraft = useDailyStore((state) => state.setDraft);
  const saveDraft = useCallback((data: unknown) => setDraft(id, { date: today, data } satisfies GameDraft), [id, setDraft, today]);
  const clearDraft = useCallback(() => setDraft(id, null), [id, setDraft]);
  const finish = useCallback((score: number, mode: ScoreMode) => finishGame(id, today, score, mode), [finishGame, id, today]);
  return {
    ready,
    today,
    record,
    streak: ready ? visibleStreak(record, today) : 0,
    best: ready ? (record.days[today] ?? null) : null,
    draft: ready && record.draft?.date === today ? record.draft.data : null,
    saveDraft,
    clearDraft,
    finish,
  };
}
