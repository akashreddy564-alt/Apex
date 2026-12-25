import { MOCK_USER_ID } from '@/data/mockTrails';
import { countStep } from '@/lib/firstHike';
import type { ImportSplit, Ratings } from '@/lib/georgiaImport';
import { newId } from '@/lib/geo';
import { backlogHikeDate } from '@/lib/pastBacklog';
import { buildPastHikeLog } from '@/lib/pastHike';
import { DEFAULT_HIKE_TYPE, positionForInsert, rankingsToSync, sortByPosition } from '@/lib/ranking';
import { holdPosts, pushLog, pushPost, pushRankings } from '@/lib/remoteSync';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';

/**
 * Adds an imported list: a past hike with no date for each trail not logged
 * yet, then the rankings in the page's order. New hikes go below what's already
 * ranked with the same rating, so nothing you placed yourself moves down.
 * Returns once it's all on the phone; uploads carry on behind it.
 */
export function saveImport(split: ImportSplit, ratings: Ratings): { ranked: number; logged: number } {
  const now = new Date();
  const logged = new Set(useTrailCache.getState().logs.map((log) => log.trail_id));
  const placing = split.toRank.filter((id) => ratings[id]);
  const logs = [...placing, ...split.toLog]
    .filter((id) => !logged.has(id))
    .flatMap((trailId) => buildPastHikeLog({ trailId, hikedOn: backlogHikeDate({ kind: 'unset' }, now), now, dateUnknown: true }) ?? []);
  for (const log of logs) useTrailCache.getState().upsertLog(log);
  if (logs.length > 0) void countStep('hike_saved');

  const before = useRankingStore.getState().rankings;
  for (const trailId of placing) {
    const bucket = ratings[trailId]!;
    const { rankings, place } = useRankingStore.getState();
    const below = sortByPosition(rankings.filter((row) => row.bucket === bucket && row.hike_type === DEFAULT_HIKE_TYPE)).map((row) => row.position);
    place(
      {
        id: newId(),
        user_id: MOCK_USER_ID,
        trail_id: trailId,
        hike_type: DEFAULT_HIKE_TYPE,
        bucket,
        position: positionForInsert(below, below.length),
        comparison_count: 0,
        updated_at: now.toISOString(),
        score: 0,
        difficulty: null,
      },
      [],
    );
  }
  if (placing.length > 0) void countStep('hike_ranked');
  const changed = rankingsToSync(before, useRankingStore.getState().rankings);

  void (async () => {
    const ids = logs.map((log) => log.id);
    await holdPosts(ids);
    // The hike first: a ranking or a post for one the server hasn't seen waits its turn.
    for (const log of logs) await pushLog(log);
    if (changed.length > 0) await pushRankings(changed);
    for (const id of ids) await pushPost(id);
  })().catch(() => undefined);

  return { ranked: placing.length, logged: logs.length };
}
