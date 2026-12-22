/**
 * The trails offered before you type anything: the ones you hiked last, each
 * once, newest first. Pure, so it runs under node tests.
 */
export function pickerSuggestions<T extends { id: string }>(
  logs: readonly { trail_id: string; created_at: string }[],
  trails: readonly T[],
  limit = 5,
): T[] {
  const byId = new Map(trails.map((trail) => [trail.id, trail]));
  const out = new Map<string, T>();
  for (const log of [...logs].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))) {
    const trail = byId.get(log.trail_id);
    if (trail && !out.has(trail.id)) out.set(trail.id, trail);
    if (out.size === limit) break;
  }
  return [...out.values()];
}
