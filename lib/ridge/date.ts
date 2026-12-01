/**
 * Local calendar for Ridge. The puzzle flips at the phone's midnight, the way
 * Wordle does, so the key is the local date rather than UTC.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** Days since 2026-01-01, plus one. 2026-01-01 is Ridge #1. */
const EPOCH_UTC = Date.UTC(2026, 0, 1);

export function isDateKey(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/** Local `YYYY-MM-DD`. */
export function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function dateFromKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1);
}

export function previousDateKey(key: string): string {
  const date = dateFromKey(key);
  date.setDate(date.getDate() - 1);
  return dateKey(date);
}

/** Sunday = 0, matching `Date#getDay`. */
export function weekdayIndex(key: string): number {
  return dateFromKey(key).getDay();
}

export function weekdayName(key: string): string {
  return WEEKDAYS[weekdayIndex(key)] ?? 'Sunday';
}

export function weekdayShort(key: string): string {
  return WEEKDAYS_SHORT[weekdayIndex(key)] ?? 'Sun';
}

export function monthShort(key: string): string {
  return MONTHS[dateFromKey(key).getMonth()] ?? 'Jan';
}

export function dayOfMonth(key: string): number {
  return dateFromKey(key).getDate();
}

/** Shared puzzle number. Stable across time zones because both ends are UTC midnights. */
export function puzzleNumber(key: string): number {
  const [year, month, day] = key.split('-').map(Number);
  const utc = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1);
  return Math.round((utc - EPOCH_UTC) / 86_400_000) + 1;
}
