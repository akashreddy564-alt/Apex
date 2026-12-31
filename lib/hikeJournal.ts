/**
 * The Log's journal: hikes newest first, grouped by year, with lifetime
 * totals. Pure, so node tests can run it (no `@/` imports).
 */
export interface JournalLog {
  id: string;
  created_at: string;
  /** A past hike whose day isn't known. It never gets a made-up year. */
  date_unknown?: boolean;
  distance_km?: number | null;
  elevation_gain_m?: number | null;
}

export interface JournalYear<L> {
  /** Null for hikes with no known date, which come last. */
  year: number | null;
  /** Every hike that year, even when only some are listed. */
  count: number;
  logs: L[];
}

function yearOf(log: JournalLog): number | null {
  if (log.date_unknown) return null;
  const year = new Date(log.created_at).getFullYear();
  return Number.isNaN(year) ? null : year;
}

/** The newest `limit` hikes by year. A year's count covers the ones not listed yet. */
export function journalYears<L extends JournalLog>(logs: readonly L[], limit = Infinity): JournalYear<L>[] {
  const at = (log: L) => Date.parse(log.created_at) || 0;
  const years = new Map<number | null, L[]>();
  for (const log of [...logs].sort((a, b) => at(b) - at(a))) {
    const year = yearOf(log);
    years.set(year, [...(years.get(year) ?? []), log]);
  }
  let left = limit;
  return [...years.entries()]
    .sort(([a], [b]) => (b ?? -Infinity) - (a ?? -Infinity))
    .flatMap(([year, all]) => {
      const shown = all.slice(0, Math.max(0, left));
      left -= shown.length;
      return shown.length > 0 ? [{ year, count: all.length, logs: shown }] : [];
    });
}

/** The latest `count` hikes in the journal's order, undated ones last. */
export function newestHikes<L extends JournalLog>(logs: readonly L[], count: number): L[] {
  return journalYears(logs, count).flatMap((year) => year.logs);
}

/** Everything logged so far. Only the hikes' own numbers: a catalog figure is a guess. */
export function lifetimeTotals(logs: readonly JournalLog[]): { hikes: number; distanceKm: number; gainM: number } {
  const sum = (pick: (log: JournalLog) => number | null | undefined) =>
    logs.reduce((total, log) => total + Math.max(0, pick(log) ?? 0), 0);
  return { hikes: logs.length, distanceKm: sum((l) => l.distance_km), gainM: sum((l) => l.elevation_gain_m) };
}
