/**
 * Local calendar for the daily prototypes. The puzzle flips at the phone's
 * midnight, so the key is the local date.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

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

export function monthShort(key: string): string {
  return MONTHS[dateFromKey(key).getMonth()] ?? 'Jan';
}

export function dayOfMonth(key: string): number {
  return dateFromKey(key).getDate();
}

/** Shared day number. 2026-01-01 is #1. Stable across time zones. */
export function puzzleNumber(key: string): number {
  const [year, month, day] = key.split('-').map(Number);
  const utc = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1);
  return Math.round((utc - EPOCH_UTC) / 86_400_000) + 1;
}

/** Switchback's first public day: #1. */
export const SWITCHBACK_FIRST_DAY = '2026-12-01';

/** Switchback's own count, from its first day (so the launch week reads #1–#10, not #341). */
export function switchbackNumber(key: string): number {
  return puzzleNumber(key) - puzzleNumber(SWITCHBACK_FIRST_DAY) + 1;
}

export function dayLabel(key: string): string {
  return `${monthShort(key)} ${dayOfMonth(key)}`;
}
