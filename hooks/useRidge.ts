import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { haptics } from '@/components/motion';
import { dateKey } from '@/lib/ridge/date';
import { isLegalPrefix, isSolved, ridgeFor, sameCell, stepPath, type Cell } from '@/lib/ridge/puzzle';
import { emptyRidge, visibleStreak, weekMarks, type WeekMark } from '@/lib/ridge/stats';
import { useRidgeHydrated, useRidgeStore } from '@/stores/ridgeStore';

export type RidgePhase = 'play' | 'celebrate' | 'result';

function useToday(): string {
  const [today, setToday] = useState(() => dateKey(new Date()));
  useFocusEffect(
    useCallback(() => {
      setToday(dateKey(new Date()));
    }, []),
  );
  return today;
}

/** Home's one line. No clock, no draft. */
export function useRidgeSummary(): {
  today: string;
  name: string;
  best: number | null;
  streak: number;
  ready: boolean;
} {
  const today = useToday();
  const ready = useRidgeHydrated();
  const puzzle = ridgeFor(today);
  const best = useRidgeStore((s) => (ready ? s.days[today] : undefined));
  const currentStreak = useRidgeStore((s) => s.currentStreak);
  const lastSolved = useRidgeStore((s) => s.lastSolved);
  const streak = ready
    ? visibleStreak({ ...emptyRidge(), currentStreak, lastSolved }, today)
    : 0;
  return { today, name: puzzle.name, best: best ?? null, streak, ready };
}

/**
 * Today's ridge. The board comes from the date; the streak and the half-drawn
 * route come off the phone. Reopening a finished day shows the result.
 */
export function useRidge() {
  const today = useToday();
  const ready = useRidgeHydrated();
  const puzzle = ridgeFor(today);
  const days = useRidgeStore((s) => s.days);
  const draft = useRidgeStore((s) => s.draft);
  const currentStreak = useRidgeStore((s) => s.currentStreak);
  const maxStreak = useRidgeStore((s) => s.maxStreak);
  const solvedCount = useRidgeStore((s) => s.solved);
  const lastSolved = useRidgeStore((s) => s.lastSolved);
  const recordSolve = useRidgeStore((s) => s.recordSolve);
  const setDraft = useRidgeStore((s) => s.setDraft);

  const [path, setPath] = useState<Cell[]>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [phase, setPhase] = useState<RidgePhase>('play');
  const [runSeconds, setRunSeconds] = useState<number | null>(null);
  const [rejectNonce, setRejectNonce] = useState(0);

  const pathRef = useRef(path);
  const elapsedRef = useRef(0);
  const origin = useRef<number | null>(null);
  const base = useRef(0);
  const restored = useRef<string | null>(null);
  const rejected = useRef('');
  pathRef.current = path;

  const best = ready ? (days[today] ?? null) : null;
  const streak = ready ? visibleStreak({ ...emptyRidge(), currentStreak, lastSolved }, today) : 0;
  const marks: WeekMark[] = weekMarks(days, today);

  useEffect(() => {
    restored.current = null;
    pathRef.current = [];
    base.current = 0;
    origin.current = null;
    elapsedRef.current = 0;
    setPath([]);
    setElapsedMs(0);
    setRunSeconds(null);
    setPhase('play');
  }, [today]);

  useEffect(() => {
    if (!ready || restored.current === today) return;
    if (pathRef.current.length > 0) {
      restored.current = today;
      return;
    }
    restored.current = today;
    const legal = draft && draft.date === today && isLegalPrefix(draft.path, puzzle) ? draft : null;
    if (legal && legal.path.length > 0) {
      base.current = legal.elapsedMs;
      origin.current = null;
      elapsedRef.current = legal.elapsedMs;
      pathRef.current = legal.path;
      setElapsedMs(legal.elapsedMs);
      setPath(legal.path);
      setPhase('play');
      return;
    }
    if (days[today] != null) setPhase('result');
  }, [days, draft, puzzle, ready, today]);

  const running = phase === 'play' && path.length > 0;
  useEffect(() => {
    if (!running) {
      if (origin.current != null) {
        base.current += Date.now() - origin.current;
        origin.current = null;
        elapsedRef.current = base.current;
        setElapsedMs(base.current);
      }
      return;
    }
    if (origin.current == null) origin.current = Date.now();
    const id = setInterval(() => {
      const ms = base.current + (origin.current == null ? 0 : Date.now() - origin.current);
      elapsedRef.current = ms;
      setElapsedMs(ms);
    }, 200);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (!ready || phase !== 'play') return;
    const handle = setTimeout(() => {
      const current = pathRef.current;
      if (current.length === 0) setDraft(null);
      else setDraft({ date: today, path: current, elapsedMs: Math.round(elapsedRef.current) });
    }, 250);
    return () => clearTimeout(handle);
  }, [path, phase, ready, setDraft, today]);

  const step = useCallback(
    (r: number, c: number) => {
      if (!ready || phase !== 'play') return;
      const result = stepPath(pathRef.current, { r, c }, puzzle);
      if (result.effect === 'ignore') return;
      if (result.effect === 'reject') {
        const key = `${r},${c}`;
        if (rejected.current === key) return;
        rejected.current = key;
        haptics.reject();
        setRejectNonce((n) => n + 1);
        return;
      }
      rejected.current = '';
      if (result.effect === 'undo') haptics.select();
      else {
        const landed = result.path[result.path.length - 1];
        const cairn = landed != null && puzzle.cairns.some((cell, index) => index > 0 && sameCell(cell, landed));
        if (cairn) haptics.tapMedium();
        else haptics.select();
      }
      pathRef.current = result.path;
      setPath(result.path);
      if (result.path.length === 0) {
        base.current = 0;
        origin.current = null;
        elapsedRef.current = 0;
        setElapsedMs(0);
        return;
      }
      if (!isSolved(result.path, puzzle)) return;
      if (origin.current != null) {
        base.current += Date.now() - origin.current;
        origin.current = null;
      }
      const ms = base.current;
      elapsedRef.current = ms;
      setElapsedMs(ms);
      const seconds = Math.max(1, Math.round(ms / 1000));
      setRunSeconds(seconds);
      recordSolve(today, seconds);
      setPhase('celebrate');
    },
    [phase, puzzle, ready, recordSolve, today],
  );

  const undo = useCallback(() => {
    if (phase !== 'play' || pathRef.current.length === 0) return;
    const next = pathRef.current.slice(0, -1);
    pathRef.current = next;
    haptics.select();
    setPath(next);
    if (next.length === 0) {
      base.current = 0;
      origin.current = null;
      elapsedRef.current = 0;
      setElapsedMs(0);
    }
  }, [phase]);

  const clear = useCallback(() => {
    if (phase !== 'play' || pathRef.current.length === 0) return;
    pathRef.current = [];
    base.current = 0;
    origin.current = null;
    elapsedRef.current = 0;
    haptics.tapLight();
    setPath([]);
    setElapsedMs(0);
  }, [phase]);

  const reveal = useCallback(() => setPhase('result'), []);

  const replay = useCallback(() => {
    pathRef.current = [];
    base.current = 0;
    origin.current = null;
    elapsedRef.current = 0;
    setPath([]);
    setElapsedMs(0);
    setRunSeconds(null);
    setPhase('play');
  }, []);

  const shownSeconds = phase === 'play' ? null : (runSeconds ?? best);

  return {
    ready,
    today,
    puzzle,
    streak,
    maxStreak,
    solvedCount,
    best,
    path,
    elapsedMs,
    phase,
    shownSeconds,
    rejectNonce,
    marks,
    step,
    undo,
    clear,
    reveal,
    replay,
  };
}
