import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { haptics } from '@/components/motion';
import { useDailyGame } from '@/hooks/useDaily';
import { RESULT_BEAT_MS } from '@/lib/peakline/ridge';
import { MAX_ELEV, MIN_ELEV, STATIONS, feedback, peakLineFor, type Reading } from '@/lib/peakline/puzzle';
import { submitPeakLine } from '@/lib/peakline/remote';

interface Draft {
  heights: number[];
  reads: number;
  readings: Reading[] | null;
}

function readDraft(data: unknown): Draft | null {
  if (!data || typeof data !== 'object') return null;
  const draft = data as { heights?: unknown; reads?: unknown; readings?: unknown };
  if (!Array.isArray(draft.heights) || draft.heights.length !== STATIONS) return null;
  if (draft.heights.some((height) => typeof height !== 'number' || height < MIN_ELEV || height > MAX_ELEV)) return null;
  if (typeof draft.reads !== 'number') return null;
  const readings = draft.readings;
  if (readings != null) {
    if (!Array.isArray(readings) || readings.length !== STATIONS) return null;
    if (readings.some((reading) => reading !== 'higher' && reading !== 'lower' && reading !== 'on')) return null;
  }
  return {
    heights: draft.heights.map((height) => Math.round(height as number)),
    reads: Math.max(0, Math.round(draft.reads)),
    readings: (readings as Reading[] | null) ?? null,
  };
}

export function usePeakLine() {
  const daily = useDailyGame('peakline');
  const puzzle = useMemo(() => peakLineFor(daily.today), [daily.today]);
  const [heights, setHeights] = useState<number[]>(() => Array.from({ length: STATIONS }, () => 6));
  const [readings, setReadings] = useState<Reading[] | null>(null);
  const [reads, setReads] = useState(0);
  const [done, setDone] = useState(false);
  const restored = useRef<string | null>(null);
  const cueTimers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => {
    cueTimers.current.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    restored.current = null;
    setHeights(Array.from({ length: STATIONS }, () => 6));
    setReadings(null);
    setReads(0);
    setDone(false);
  }, [daily.today]);

  useEffect(() => {
    if (!daily.ready || restored.current === daily.today) return;
    restored.current = daily.today;
    const draft = readDraft(daily.draft);
    if (draft && draft.reads > 0) {
      setHeights(draft.heights);
      setReadings(draft.readings);
      setReads(draft.reads);
      return;
    }
    if (daily.best != null) setDone(true);
  }, [daily.best, daily.draft, daily.ready, daily.today]);

  useEffect(() => {
    if (!daily.ready || done) return;
    const handle = setTimeout(() => {
      if (reads === 0) daily.clearDraft();
      else daily.saveDraft({ heights, reads, readings });
    }, 200);
    return () => clearTimeout(handle);
  }, [daily.clearDraft, daily.ready, daily.saveDraft, done, heights, readings, reads]);

  const nudge = useCallback((index: number, direction: -1 | 1) => {
    if (readings?.[index] === 'on') return;
    const height = heights[index];
    if (height == null) return;
    const next = Math.min(MAX_ELEV, Math.max(MIN_ELEV, height + direction));
    if (next === height) return;
    haptics.select();
    setHeights((current) => current.map((value, i) => (i === index ? next : value)));
  }, [heights, readings]);

  const commit = useCallback(() => {
    if (!daily.ready || done) return;
    const next = feedback(puzzle.line, heights);
    const count = reads + 1;
    const solved = next.every((reading) => reading === 'on');
    setReadings(next);
    setReads(count);
    cueTimers.current.forEach(clearTimeout);
    cueTimers.current = next.map((reading, index) =>
      setTimeout(() => {
        if (reading === 'higher') haptics.tapLight();
        else if (reading === 'lower') haptics.select();
        else haptics.tapMedium();
      }, index * RESULT_BEAT_MS),
    );
    if (solved) {
      cueTimers.current.push(setTimeout(() => haptics.success(), next.length * RESULT_BEAT_MS + 40));
      daily.finish(count, 'low');
      void submitPeakLine(daily.today, count);
      setDone(true);
    }
  }, [daily, done, heights, puzzle.line, reads]);

  const replay = useCallback(() => {
    setHeights(Array.from({ length: STATIONS }, () => 6));
    setReadings(null);
    setReads(0);
    setDone(false);
  }, []);

  return { ...daily, puzzle, heights, readings, reads, done, nudge, commit, replay };
}
