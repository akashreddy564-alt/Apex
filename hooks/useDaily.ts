import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { dateKey } from '@/lib/daily/date';
import { visibleStreak, type GameDraft, type GameId, type ScoreMode } from '@/lib/daily/record';
import { useDailyHydrated, useDailyStore } from '@/stores/dailyStore';

/** Milliseconds from `now` to the phone's next midnight. */
export function msToMidnight(now: Date): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime();
}

/**
 * Today's date on this phone. Turns over at midnight while the screen is
 * open, and when the app comes back from the background on a new day (the
 * screen's focus doesn't fire then), so a streak is never scored against
 * yesterday's grid.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => dateKey(new Date()));
  const check = useCallback(() => setToday(dateKey(new Date())), []);
  useFocusEffect(check);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => sub.remove();
  }, [check]);
  useEffect(() => {
    // A second past midnight, so the new date has surely begun.
    const timer = setTimeout(check, msToMidnight(new Date()) + 1000);
    return () => clearTimeout(timer);
  }, [check, today]);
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
