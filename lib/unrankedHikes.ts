import type { HikeLog, Trail } from '@/types/trail';

export interface UnrankedHike {
  trailId: string;
  name: string;
  region: string;
  /** The latest hike on it, which the ranking is about. */
  logId: string;
}

/**
 * Trails you've logged but never ranked, newest hike first. They sit under the
 * ranked list so every hike in your Log has a place on the Rankings tab.
 */
export function unrankedHikes(
  logs: Pick<HikeLog, 'id' | 'trail_id' | 'created_at'>[],
  rankedTrailIds: Iterable<string>,
  trails: Pick<Trail, 'id' | 'name' | 'region'>[],
): UnrankedHike[] {
  const ranked = new Set(rankedTrailIds);
  const byId = new Map(trails.map((t) => [t.id, t]));
  const latest = new Map<string, Pick<HikeLog, 'id' | 'trail_id' | 'created_at'>>();
  for (const log of logs) {
    if (ranked.has(log.trail_id) || !byId.has(log.trail_id)) continue;
    const seen = latest.get(log.trail_id);
    if (!seen || Date.parse(log.created_at) > Date.parse(seen.created_at)) latest.set(log.trail_id, log);
  }
  return [...latest.values()]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((log) => {
      const trail = byId.get(log.trail_id)!;
      return { trailId: trail.id, name: trail.name, region: trail.region ?? '', logId: log.id };
    });
}
