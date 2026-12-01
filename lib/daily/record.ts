/**
 * Per-game streak and draft. On the phone only. A day counts once, the first
 * time it is finished. A better score replaces the stored one and does not
 * move the streak.
 */

import { isDateKey, previousDateKey } from './date.ts';

export type GameId = 'switchback' | 'pace' | 'peakline';

export const GAME_IDS: readonly GameId[] = ['switchback', 'pace', 'peakline'];

export interface GameDraft {
  date: string;
  data: unknown;
}

export interface GameRecord {
  currentStreak: number;
  maxStreak: number;
  lastSolved: string | null;
  solved: number;
  /** Best score for that date. Lower or higher depends on the game. */
  days: Record<string, number>;
  draft: GameDraft | null;
}

export function emptyRecord(): GameRecord {
  return { currentStreak: 0, maxStreak: 0, lastSolved: null, solved: 0, days: {}, draft: null };
}

function whole(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.round(value);
}

function parseDraft(raw: unknown): GameDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const draft = raw as Record<string, unknown>;
  if (typeof draft.date !== 'string' || !isDateKey(draft.date)) return null;
  if (!('data' in draft)) return null;
  return { date: draft.date, data: draft.data };
}

export function parseRecord(raw: unknown): GameRecord {
  const blank = emptyRecord();
  if (!raw || typeof raw !== 'object') return blank;
  const record = raw as Record<string, unknown>;
  const days: Record<string, number> = {};
  if (record.days && typeof record.days === 'object') {
    for (const [key, value] of Object.entries(record.days as Record<string, unknown>)) {
      const score = whole(value);
      if (isDateKey(key) && score != null) days[key] = score;
    }
  }
  const current = whole(record.currentStreak) ?? 0;
  const max = whole(record.maxStreak) ?? 0;
  const last = typeof record.lastSolved === 'string' && isDateKey(record.lastSolved) ? record.lastSolved : null;
  return {
    currentStreak: Math.max(0, current),
    maxStreak: Math.max(max, current, 0),
    lastSolved: last,
    solved: Math.max(0, whole(record.solved) ?? Object.keys(days).length),
    days,
    draft: parseDraft(record.draft),
  };
}

export type ScoreMode = 'low' | 'high';

/** True when `next` should replace `previous` as the stored best. */
export function betterScore(mode: ScoreMode, previous: number, next: number): boolean {
  return mode === 'low' ? next < previous : next > previous;
}

/**
 * Record a finish. A new day extends the streak only when yesterday was
 * solved. An older day stores its score and leaves the streak where it is.
 */
export function applyFinish(state: GameRecord, date: string, score: number, mode: ScoreMode): GameRecord {
  if (!isDateKey(date)) return state;
  const next = whole(score);
  if (next == null) return state;
  const previous = state.days[date];
  const days = { ...state.days, [date]: previous == null ? next : betterScore(mode, previous, next) ? next : previous };
  const draft = state.draft && state.draft.date === date ? null : state.draft;
  if (previous != null) return { ...state, days, draft };
  const solved = state.solved + 1;
  if (state.lastSolved != null && date <= state.lastSolved) return { ...state, solved, days, draft };
  const currentStreak = state.lastSolved === previousDateKey(date) ? state.currentStreak + 1 : 1;
  return {
    currentStreak,
    maxStreak: Math.max(state.maxStreak, currentStreak),
    lastSolved: date,
    solved,
    days,
    draft,
  };
}

/** The streak holds through the next morning and drops once a day is missed. */
export function visibleStreak(state: GameRecord, today: string): number {
  if (!state.lastSolved || !isDateKey(today)) return 0;
  if (state.lastSolved === today || state.lastSolved === previousDateKey(today)) return state.currentStreak;
  return 0;
}
