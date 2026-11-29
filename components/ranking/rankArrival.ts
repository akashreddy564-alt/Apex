import { useSyncExternalStore } from 'react';

/**
 * Which trail just finished pairwise ranking, so the rankings list can
 * settle that row once. UI only: it never writes a score or a position.
 */
let arrivedId: string | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function markRankArrival(trailId: string): void {
  arrivedId = trailId;
  emit();
}

export function clearRankArrival(trailId?: string): void {
  if (arrivedId == null) return;
  if (trailId != null && arrivedId !== trailId) return;
  arrivedId = null;
  emit();
}

export function useRankArrival(): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => arrivedId,
    () => null,
  );
}
