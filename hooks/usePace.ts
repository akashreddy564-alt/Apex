import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { haptics } from '@/components/motion';
import { useDailyGame } from '@/hooks/useDaily';
import { paceFor, solvePace, walk, type Walk } from '@/lib/pace/puzzle';

function readTake(data: unknown, count: number): boolean[] | null {
  if (!data || typeof data !== 'object') return null;
  const take = (data as { take?: unknown }).take;
  if (!Array.isArray(take) || take.length !== count || take.some((value) => typeof value !== 'boolean')) return null;
  return take as boolean[];
}

export function usePace() {
  const daily = useDailyGame('pace');
  const puzzle = useMemo(() => paceFor(daily.today), [daily.today]);
  const plan = useMemo(() => solvePace(puzzle), [puzzle]);
  const [take, setTake] = useState<boolean[]>(() => puzzle.legs.map(() => false));
  const [last, setLast] = useState<Walk | null>(null);
  const [done, setDone] = useState(false);
  const restored = useRef<string | null>(null);

  useEffect(() => {
    restored.current = null;
    setTake(puzzle.legs.map(() => false));
    setLast(null);
    setDone(false);
  }, [daily.today, puzzle.legs]);

  useEffect(() => {
    if (!daily.ready || restored.current === daily.today) return;
    restored.current = daily.today;
    const saved = readTake(daily.draft, puzzle.legs.length);
    if (saved) {
      setTake(saved);
      return;
    }
    if (daily.best != null) setDone(true);
  }, [daily.best, daily.draft, daily.ready, daily.today, puzzle.legs.length]);

  useEffect(() => {
    if (!daily.ready || done) return;
    const handle = setTimeout(() => {
      if (take.every((stop) => !stop)) daily.clearDraft();
      else daily.saveDraft({ take });
    }, 200);
    return () => clearTimeout(handle);
  }, [daily.clearDraft, daily.ready, daily.saveDraft, done, take]);

  const toggle = useCallback(
    (index: number) => {
      if (!daily.ready || done || !puzzle.legs[index]?.offer) return;
      haptics.select();
      setTake((current) => current.map((stop, i) => (i === index ? !stop : stop)));
      setLast(null);
    },
    [daily.ready, done, puzzle.legs],
  );

  const setOut = useCallback(() => {
    if (!daily.ready || done || !plan) return;
    const result = walk(puzzle.legs, take);
    setLast(result);
    if (result.ok && result.light === plan.light) {
      haptics.success();
      daily.finish(result.light, 'high');
      setDone(true);
      return;
    }
    if (result.ok) haptics.select();
    else haptics.reject();
  }, [daily, done, plan, puzzle.legs, take]);

  const replay = useCallback(() => {
    setTake(puzzle.legs.map(() => false));
    setLast(null);
    setDone(false);
  }, [puzzle.legs]);

  return { ...daily, puzzle, plan, take, last, done, toggle, setOut, replay };
}
