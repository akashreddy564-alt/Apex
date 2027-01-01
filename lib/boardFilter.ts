/**
 * Choosing which hikes a ranked list shows, by effort and distance. Filters only
 * pick from the list and count places again: no score or order ever changes.
 * The same rules as `my_trail_board_by` and `*_trail_board_by` (migration 075);
 * lib/fixtures/board-filters.json is run through both. Pure.
 */
import { bands, placeWords } from './clubs/boards.ts';

export interface BoardWants {
  /** "0" (Easiest) to "4" (Very strenuous), or "none" for hikes that can't be rated. */
  level: string | null;
  /** Index into DISTANCES. */
  band: number | null;
}
export const NO_WANTS: BoardWants = { level: null, band: null };
export const DISTANCES = bands('mi');
export const isFiltered = (w: BoardWants) => w.level !== null || w.band !== null;

export interface Sized {
  distanceKm: number | null;
  level: number | null;
}

export function fits(hike: Sized, w: BoardWants): boolean {
  if (w.level !== null && String(hike.level ?? 'none') !== w.level) return false;
  if (w.band === null) return true;
  const { min_m, max_m } = DISTANCES[w.band] ?? {};
  if (hike.distanceKm == null) return false;
  const m = hike.distanceKm * 1000;
  return (min_m === undefined || m >= min_m) && (max_m === undefined || m <= max_m);
}

/** Keeps the order it's given. `overall` is the place in the whole list. */
export function narrow<T>(list: readonly T[], sizeOf: (row: T) => Sized, w: BoardWants): { row: T; place: number; overall: number; total: number }[] {
  const kept = list.map((row, i) => ({ row, overall: i + 1 })).filter(({ row }) => fits(sizeOf(row), w));
  return kept.map((k, i) => ({ ...k, place: i + 1, total: kept.length }));
}

/** "#2 of 14 moderate hikes" */
export const placeLine = (place: number, total: number, w: BoardWants) => placeWords(place, total, w.level, w.band !== null);

/** What the server's boards take. */
export function boardArgs(w: BoardWants): { levels?: string[]; min_m?: number; max_m?: number } {
  const band = w.band === null ? undefined : DISTANCES[w.band];
  return { ...(w.level !== null && { levels: [w.level] }), ...(band?.min_m !== undefined && { min_m: band.min_m }), ...(band?.max_m !== undefined && { max_m: band.max_m }) };
}

/** Fewer than this many alike, and a place among them says nothing. */
const ENOUGH = 3;

/** Where one hike stands among the ones about as hard, or null when that isn't worth saying. */
export function placeAmongAlike<T>(list: readonly T[], levelOf: (row: T) => number | null, is: (row: T) => boolean): { level: number; place: number; total: number; rows: T[] } | null {
  const mine = list.find(is);
  const level = mine === undefined ? null : levelOf(mine);
  if (level === null) return null;
  const rows = list.filter((row) => levelOf(row) === level);
  if (rows.length < ENOUGH || rows.length === list.length) return null;
  return { level, place: rows.findIndex(is) + 1, total: rows.length, rows };
}
