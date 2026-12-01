import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { haptics } from '@/components/motion';
import { useDailyGame } from '@/hooks/useDaily';
import { segmentFits, switchbackFor, type SwitchbackPuzzle } from '@/lib/switchback/puzzle';

interface Draft {
  placed: Record<number, string>;
  moves: number;
}

function readDraft(data: unknown, puzzle: SwitchbackPuzzle): Draft | null {
  if (!data || typeof data !== 'object') return null;
  const draft = data as { placed?: unknown; moves?: unknown };
  if (!draft.placed || typeof draft.placed !== 'object' || typeof draft.moves !== 'number') return null;
  const placed: Record<number, string> = {};
  for (const [key, value] of Object.entries(draft.placed as Record<string, unknown>)) {
    const id = Number(key);
    const gap = puzzle.gaps.find((item) => item.id === id);
    const segment = puzzle.tray.find((item) => item.id === value);
    if (!gap || !segment || !segmentFits(gap, segment, puzzle.profile[gap.from]!)) return null;
    placed[id] = segment.id;
  }
  return { placed, moves: Math.max(0, Math.round(draft.moves)) };
}

export function useSwitchback() {
  const daily = useDailyGame('switchback');
  const puzzle = useMemo(() => switchbackFor(daily.today), [daily.today]);
  const [placed, setPlaced] = useState<Record<number, string>>({});
  const [moves, setMoves] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [reject, setReject] = useState(0);
  const [done, setDone] = useState(false);
  const restored = useRef<string | null>(null);

  useEffect(() => {
    restored.current = null;
    setPlaced({});
    setMoves(0);
    setSelected(null);
    setDone(false);
  }, [daily.today]);

  useEffect(() => {
    if (!daily.ready || restored.current === daily.today) return;
    restored.current = daily.today;
    const draft = readDraft(daily.draft, puzzle);
    if (draft && Object.keys(draft.placed).length > 0) {
      setPlaced(draft.placed);
      setMoves(draft.moves);
      return;
    }
    if (daily.best != null) setDone(true);
  }, [daily.best, daily.draft, daily.ready, daily.today, puzzle]);

  useEffect(() => {
    if (!daily.ready || done) return;
    const handle = setTimeout(() => {
      if (moves === 0 && Object.keys(placed).length === 0) daily.clearDraft();
      else daily.saveDraft({ placed, moves });
    }, 200);
    return () => clearTimeout(handle);
  }, [daily.clearDraft, daily.ready, daily.saveDraft, done, moves, placed]);

  const place = useCallback(
    (segmentId: string) => {
      if (!daily.ready || done || selected == null) return;
      if (placed[selected]) return;
      const gap = puzzle.gaps.find((item) => item.id === selected);
      const segment = puzzle.tray.find((item) => item.id === segmentId);
      if (!gap || !segment) return;
      if (Object.values(placed).includes(segmentId)) return;
      const score = moves + 1;
      setMoves(score);
      if (!segmentFits(gap, segment, puzzle.profile[gap.from]!)) {
        haptics.reject();
        setReject((count) => count + 1);
        return;
      }
      haptics.select();
      const next = { ...placed, [gap.id]: segmentId };
      setPlaced(next);
      if (puzzle.gaps.every((item) => next[item.id])) {
        haptics.success();
        daily.finish(score, 'low');
        setDone(true);
      }
    },
    [daily, done, moves, placed, puzzle, selected],
  );

  const replay = useCallback(() => {
    setPlaced({});
    setMoves(0);
    setSelected(null);
    setDone(false);
  }, []);

  return { ...daily, puzzle, placed, moves, selected, setSelected, reject, done, place, replay };
}
