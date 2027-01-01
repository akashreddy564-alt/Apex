import type { HistoryRow } from './clubsApi.ts';
import { buildPastHikeLog } from './pastHike.ts';
import type { HikeLog } from '../types/trail.ts';

/** An imported hike as one of your logged hikes, with only what the file said. `rank_import` (076) saves the same one. */
export function importAsLog(h: Pick<HistoryRow, 'trail_id' | 'hiked_on' | 'distance_m' | 'gain_m'>, now = new Date()): HikeLog | null {
  if (!h.trail_id) return null;
  return buildPastHikeLog({
    trailId: h.trail_id,
    // No day in the file: last January, like a past hike with no day, so it's never this week.
    hikedOn: h.hiked_on ? new Date(`${h.hiked_on}T12:00:00`) : new Date(now.getFullYear() - 1, 0, 1),
    dateUnknown: !h.hiked_on,
    distanceKm: h.distance_m === null ? null : Math.round(h.distance_m / 10) / 100,
    elevationGainM: h.gain_m,
    now,
  });
}
