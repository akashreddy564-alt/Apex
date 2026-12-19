/** What the Switchback results card says. Pure, for node tests. */

import { formatTime } from './puzzle.ts';

/** The server's average in seconds; null when it has none yet (you're the only finisher). */
export function parseAverage(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null;
}

function gap(seconds: number): string {
  if (seconds >= 60) return formatTime(seconds);
  return `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
}

/** Celebrates beating the average; a slower time just gets credit for the solve. */
export function resultLine(seconds: number, average: number | null, words: number): string {
  if (average != null) {
    const ahead = average - Math.round(seconds);
    if (ahead > 0) return `${gap(ahead)} faster than today’s average`;
    if (ahead === 0) return 'Right on today’s average';
  }
  return `All ${words} words found`;
}

/** Bar lengths for your time and the average: the longer one fills the row. */
export function timeBars(seconds: number, average: number): { you: number; average: number } {
  const top = Math.max(seconds, average, 1);
  return { you: seconds / top, average: average / top };
}
