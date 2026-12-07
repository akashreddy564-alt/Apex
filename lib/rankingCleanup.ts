/** A ranked trail you no longer have any hike of leaves your list. */

/** Trails ranked here with no hike of them left in `logs`. */
export function unloggedRankedTrails(
  rankings: readonly { trail_id: string }[],
  logs: readonly { trail_id: string }[],
): string[] {
  const hiked = new Set(logs.map((log) => log.trail_id));
  return [...new Set(rankings.map((r) => r.trail_id))].filter((id) => !hiked.has(id));
}
