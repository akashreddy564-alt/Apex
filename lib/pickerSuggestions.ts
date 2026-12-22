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

/** Puts trails named what you typed ahead of ones that only match by place: "mount" finds Mount Si before Emerald Lake, Rocky Mountain NP. */
export function byNameFirst<T extends { name: string }>(trails: readonly T[], query: string): T[] {
  const wanted = query.trim().toLowerCase();
  const tier = (name: string) => {
    const text = name.toLowerCase();
    return text.startsWith(wanted) ? 0 : text.includes(wanted) ? 1 : 2;
  };
  return [...trails].sort((a, b) => tier(a.name) - tier(b.name));
}
