/**
 * Ridge's record: streak, pace, and the share card. Pure. The store persists
 * the result of `applySolve`; nothing here touches the network or the board.
 */

import { dateKey, dayOfMonth, isDateKey, monthShort, previousDateKey, weekdayShort } from './date.ts';

export interface RidgeDraft {
  date: string;
  path: { r: number; c: number }[];
  elapsedMs: number;
}

export interface RidgeRecord {
  currentStreak: number;
  maxStreak: number;
  /** Last solved `YYYY-MM-DD`, or null. */
  lastSolved: string | null;
  solved: number;
  /** Best seconds keyed by date. */
  days: Record<string, number>;
  draft: RidgeDraft | null;
}

export function emptyRidge(): RidgeRecord {
  return { currentStreak: 0, maxStreak: 0, lastSolved: null, solved: 0, days: {}, draft: null };
}

function finiteSeconds(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return Math.round(value);
}

function parseDraft(raw: unknown): RidgeDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const draft = raw as Record<string, unknown>;
  if (typeof draft.date !== 'string' || !isDateKey(draft.date)) return null;
  const elapsed = finiteSeconds(draft.elapsedMs);
  if (elapsed == null || !Array.isArray(draft.path)) return null;
  const path: { r: number; c: number }[] = [];
  for (const step of draft.path) {
    if (!step || typeof step !== 'object') return null;
    const cell = step as Record<string, unknown>;
    if (typeof cell.r !== 'number' || typeof cell.c !== 'number') return null;
    if (!Number.isInteger(cell.r) || !Number.isInteger(cell.c) || cell.r < 0 || cell.c < 0) return null;
    path.push({ r: cell.r, c: cell.c });
  }
  return { date: draft.date, path, elapsedMs: elapsed };
}

/** Anything older or broken becomes an empty record rather than a thrown puzzle. */
export function parseRidge(raw: unknown): RidgeRecord {
  const blank = emptyRidge();
  if (!raw || typeof raw !== 'object') return blank;
  const record = raw as Record<string, unknown>;
  const days: Record<string, number> = {};
  if (record.days && typeof record.days === 'object') {
    for (const [key, value] of Object.entries(record.days as Record<string, unknown>)) {
      const seconds = finiteSeconds(value);
      if (isDateKey(key) && seconds != null) days[key] = seconds;
    }
  }
  const last = typeof record.lastSolved === 'string' && isDateKey(record.lastSolved) ? record.lastSolved : null;
  const current = finiteSeconds(record.currentStreak) ?? 0;
  const max = finiteSeconds(record.maxStreak) ?? 0;
  const solved = finiteSeconds(record.solved) ?? Object.keys(days).length;
  return {
    currentStreak: current,
    maxStreak: Math.max(max, current),
    lastSolved: last,
    solved,
    days,
    draft: parseDraft(record.draft),
  };
}

/**
 * Record a finish. A better time on a day already solved replaces the best
 * and does not move the streak. Solving a new day extends the streak only
 * when yesterday was solved; a gap starts it over at one. Backfilling an
 * older day stores the time and leaves the streak where it is.
 */
export function applySolve(state: RidgeRecord, date: string, seconds: number): RidgeRecord {
  if (!isDateKey(date)) return state;
  const secs = finiteSeconds(seconds);
  if (secs == null) return state;
  const previous = state.days[date];
  const days = { ...state.days, [date]: previous == null ? secs : Math.min(previous, secs) };
  const draft = state.draft && state.draft.date === date ? null : state.draft;
  if (previous != null) {
    return { ...state, days, draft };
  }
  const solved = state.solved + 1;
  const advancing = state.lastSolved == null || date > state.lastSolved;
  if (!advancing) {
    return { ...state, solved, days, draft };
  }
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

/**
 * The streak still counts on the morning after a solve. It drops to zero
 * once a day has passed unfinished. Reading it does not write.
 */
export function visibleStreak(state: RidgeRecord, today: string): number {
  if (!state.lastSolved || !isDateKey(today)) return 0;
  if (state.lastSolved === today || state.lastSolved === previousDateKey(today)) return state.currentStreak;
  return 0;
}

export function formatRidgeTime(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const minute = Math.floor(whole / 60);
  const second = whole % 60;
  if (minute >= 60) {
    const hour = Math.floor(minute / 60);
    const rest = minute % 60;
    return `${hour}:${String(rest).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
  }
  return `${minute}:${String(second).padStart(2, '0')}`;
}

/** Five is a clean line, one is a scramble. A finish is never zero. */
export function paceBand(seconds: number, par: number): number {
  if (!(par > 0) || !(seconds >= 0)) return 1;
  const ratio = seconds / par;
  if (ratio <= 0.75) return 5;
  if (ratio <= 1) return 4;
  if (ratio <= 1.35) return 3;
  if (ratio <= 1.8) return 2;
  return 1;
}

export function paceLabel(seconds: number, par: number): string {
  switch (paceBand(seconds, par)) {
    case 5:
      return 'Clean line';
    case 4:
      return 'Under par';
    case 3:
      return 'On pace';
    case 2:
      return 'Long way';
    default:
      return 'Scramble';
  }
}

export interface ShareInput {
  date: string;
  number: number;
  rows: number;
  cols: number;
  seconds: number;
  parSeconds: number;
  streak: number;
}

/**
 * The postcard. Pace marks only: no cell, no cairn, no path. The squares are
 * the share-card convention; the in-app result draws the same marks as views.
 */
export function shareText(input: ShareInput): string {
  const band = paceBand(input.seconds, input.parSeconds);
  const marks = `${'🟩'.repeat(band)}${'⬜'.repeat(5 - band)}`;
  const when = `${weekdayShort(input.date)} ${monthShort(input.date)} ${dayOfMonth(input.date)}`;
  return [
    `Ridge #${input.number}`,
    `${when} · ${input.rows}×${input.cols}`,
    `${formatRidgeTime(input.seconds)} · ${paceLabel(input.seconds, input.parSeconds)}`,
    marks,
    `Streak ${input.streak}`,
  ].join('\n');
}

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

export interface WeekMark {
  label: string;
  solved: boolean;
  today: boolean;
}

/** Monday-first marks for the week that contains `today`. */
export function weekMarks(days: Readonly<Record<string, number>>, today: string): WeekMark[] {
  // `new Date('YYYY-MM-DD')` parses as UTC and can slip a day west of Greenwich.
  const [year, month, day] = today.split('-').map(Number);
  const local = new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1);
  const mondayOffset = (local.getDay() + 6) % 7;
  local.setDate(local.getDate() - mondayOffset);
  return DAY_LETTERS.map((label, index) => {
    const cursor = new Date(local);
    cursor.setDate(local.getDate() + index);
    const key = dateKey(cursor);
    return { label, solved: days[key] != null, today: key === today };
  });
}
