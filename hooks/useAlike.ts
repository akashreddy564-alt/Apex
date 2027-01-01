import { useMemo } from 'react';

import { useRankings } from '@/hooks/useRankings';
import { useYourStatsByTrail } from '@/hooks/useYourTrailStats';
import { placeAmongAlike, type Sized } from '@/lib/boardFilter';
import { BUCKETS, type Bucket } from '@/lib/ranking';
import { trailNumbers } from '@/lib/trailPlan';
import { useTrailCache } from '@/stores/trailCache';
import type { LeaderboardEntry, Trail } from '@/types/trail';

/** A ranked hike's whole length and effort, as its row shows them. */
export function useSizeOf(): (trail: Trail) => Sized {
  const yours = useYourStatsByTrail();
  return useMemo(
    () => (trail) => {
      const n = trailNumbers(trail, yours.get(trail.id) ?? null);
      return { distanceKm: n?.distanceKm ?? null, level: n?.rating?.level ?? null };
    },
    [yours],
  );
}

type Ranked = Pick<LeaderboardEntry, 'trail'>;

/**
 * Where a hike stands among your hikes of the same effort: "#2 of 14 moderate
 * hikes". `landed` is a hike that has its place but isn't saved yet.
 */
export function useAlike(trailId: string, landed?: { bucket: Bucket; ordinal: number }) {
  const { sections } = useRankings();
  const fresh = useTrailCache((s) => (landed ? s.trails.find((t) => t.id === trailId) : undefined));
  const sizeOf = useSizeOf();
  const { bucket, ordinal } = landed ?? {};
  return useMemo(() => {
    const list: Ranked[] = BUCKETS.flatMap((b) => {
      const rows: Ranked[] = (sections.find((s) => s.bucket === b)?.entries ?? []).filter((e) => !bucket || e.trail.id !== trailId);
      if (b === bucket && fresh && ordinal) rows.splice(ordinal - 1, 0, { trail: fresh });
      return rows;
    });
    return placeAmongAlike(list, (e) => sizeOf(e.trail).level, (e) => e.trail.id === trailId);
  }, [sections, sizeOf, trailId, fresh, bucket, ordinal]);
}
