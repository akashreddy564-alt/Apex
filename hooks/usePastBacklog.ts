import { useCallback, useMemo, useRef, useState } from 'react';

import { haptics } from '@/components/motion/haptics';
import { MOCK_USER_ID } from '@/data/mockTrails';
import { newId } from '@/lib/geo';
import {
  addToBacklog,
  backlogSummary,
  bucketCounts,
  planCommit,
  removeFromBacklog,
  restoreToBacklog,
  rankedTrailLabel,
  summaryLine,
  withDetails,
  type BacklogItem,
  type BacklogPatch,
  type BacklogSummary,
  type BacklogWhen,
} from '@/lib/pastBacklog';
import type { PastHikeDraft } from '@/lib/pastHike';
import { describePlacement, type Bucket } from '@/lib/ranking';
import { buildUserTrail } from '@/lib/userTrail';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';
import { cleanPlace, lacksPlace } from '@/lib/placeLabel';
import type { HikeLog, Trail } from '@/types/trail';

export interface TrailStatus {
  rankedLabel: string | null;
  loggedBefore: boolean;
}

export interface RankStep {
  trailId: string;
  logId: string;
  bucket: Bucket;
  name: string;
}

export interface BacklogCommitIo {
  logPast: (draft: PastHikeDraft) => HikeLog | null;
  addTrail: (trail: Trail) => void;
  pushTrail: (trail: Trail) => void;
  pushLog: (log: HikeLog) => void;
}

export interface CommitResult {
  steps: RankStep[];
  saved: number;
  /** Every hike saved, ranked or not: the batch posts as one. */
  logIds: string[];
  refused: boolean;
}

export interface PastBacklogModel {
  items: BacklogItem[];
  notice: string | null;
  undoName: string | null;
  defaultWhen: BacklogWhen;
  summary: BacklogSummary;
  line: string;
  statusFor: (trailId: string) => TrailStatus;
  onDefaultWhen: (when: BacklogWhen) => void;
  onAddTrail: (trailId: string) => void;
  onCreate: (name: string) => void;
  onUnavailable: () => void;
  onRemove: (key: string) => void;
  onUndoRemove: () => void;
  onBucket: (key: string, bucket: Bucket) => void;
  onRankAgain: (key: string) => void;
  onKeep: (key: string) => void;
  onWhen: (key: string, when: BacklogWhen) => void;
  onPatch: (key: string, patch: BacklogPatch) => void;
  commit: (io: BacklogCommitIo) => CommitResult;
  discard: () => void;
}

/**
 * The queue of past hikes being added. Saving and ranking stay with the screen;
 * this only decides what can be added and what still needs a rating.
 */
export function usePastBacklog(): PastBacklogModel {
  const [items, setItems] = useState<BacklogItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ item: BacklogItem; index: number } | null>(null);
  const [defaultWhen, setDefaultWhen] = useState<BacklogWhen>({ kind: 'unset' });
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const whenRef = useRef(defaultWhen);
  whenRef.current = defaultWhen;
  const undoRef = useRef(undo);
  undoRef.current = undo;

  const rankings = useRankingStore((state) => state.rankings);
  const logs = useTrailCache((state) => state.logs);

  const summary = useMemo(() => backlogSummary(items, bucketCounts(rankings)), [items, rankings]);
  const line = summaryLine(summary);

  const statusFor = useCallback(
    (trailId: string): TrailStatus => {
      if (!trailId) return { rankedLabel: null, loggedBefore: false };
      const place = describePlacement(rankings, trailId);
      return {
        rankedLabel: place ? rankedTrailLabel(place.ranking.bucket, place.ordinal) : null,
        loggedBefore: logs.some((log) => log.trail_id === trailId),
      };
    },
    [logs, rankings],
  );

  const onAddTrail = useCallback((trailId: string) => {
    const trails = useTrailCache.getState().trails;
    const trail = trails.find((item) => item.id === trailId);
    if (!trail) {
      setNotice('That trail is not on this phone.');
      haptics.tapMedium();
      return;
    }
    const ranked = new Set(useRankingStore.getState().rankings.map((row) => row.trail_id));
    const result = addToBacklog(
      itemsRef.current,
      trails,
      { trailId, name: trail.name, region: trail.region },
      whenRef.current,
      newId(),
      ranked,
    );
    if (!result.ok) {
      setNotice(result.reason === 'duplicate' ? `${result.name} is already in this batch.` : 'Enter a trail name.');
      haptics.tapMedium();
      return;
    }
    setItems((current) => {
      const again = addToBacklog(current, trails, { trailId, name: trail.name, region: trail.region }, whenRef.current, result.item.key, ranked);
      return again.ok ? [...current, again.item] : current;
    });
    setNotice(null);
    haptics.tapLight();
  }, []);

  const onCreate = useCallback((name: string) => {
    const trails = useTrailCache.getState().trails;
    const ranked = new Set(useRankingStore.getState().rankings.map((row) => row.trail_id));
    const result = addToBacklog(itemsRef.current, trails, { name }, whenRef.current, newId(), ranked);
    if (!result.ok) {
      setNotice(result.reason === 'duplicate' ? `${result.name} is already in this batch.` : 'Enter a trail name.');
      haptics.tapMedium();
      return;
    }
    setItems((current) => {
      const again = addToBacklog(current, trails, { name }, whenRef.current, result.item.key, ranked);
      return again.ok ? [...current, again.item] : current;
    });
    setNotice(result.matchedExisting ? `Using ${result.item.name}.` : null);
    haptics.tapLight();
  }, []);

  const onUnavailable = useCallback(() => {
    setNotice("That trail didn't load. Name it yourself, or try again.");
    haptics.tapMedium();
  }, []);

  const onRemove = useCallback((key: string) => {
    const result = removeFromBacklog(itemsRef.current, key);
    if (!result.removed) return;
    setUndo(result.removed);
    setItems(result.items);
    setNotice(null);
    haptics.tapLight();
  }, []);

  const onUndoRemove = useCallback(() => {
    const current = undoRef.current;
    if (!current) return;
    setItems((itemsNow) => restoreToBacklog(itemsNow, current));
    setUndo(null);
    haptics.tapLight();
  }, []);

  const onBucket = useCallback((key: string, bucket: Bucket) => {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, bucket, keepRank: false } : item)));
    haptics.select();
  }, []);

  const onRankAgain = useCallback((key: string) => {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, keepRank: false, bucket: null } : item)));
    haptics.tapLight();
  }, []);

  const onKeep = useCallback((key: string) => {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, keepRank: true, bucket: null } : item)));
    haptics.select();
  }, []);

  const onWhen = useCallback((key: string, when: BacklogWhen) => {
    setItems((current) => current.map((item) => (item.key === key ? { ...item, when } : item)));
  }, []);

  const onPatch = useCallback(
    (key: string, patch: BacklogPatch) => {
      setItems((current) => current.map((item) => (item.key === key ? withDetails(item, patch) : item)));
    },
    [],
  );

  const commit = useCallback((io: BacklogCommitIo): CommitResult => {
    const now = new Date();
    const snapshot = itemsRef.current;
    const planned = planCommit(snapshot, now, (item) => ({
      logId: newId(),
      trailId: item.trailId || newId(),
    }));
    if (snapshot.length === 0) return { steps: [], saved: 0, logIds: [], refused: false };
    if (planned.blocked.length > 0) {
      setNotice('Rate each hike.');
      return { steps: [], saved: 0, logIds: [], refused: true };
    }
    // A second tap in the same moment sees an empty queue.
    itemsRef.current = [];
    const steps: RankStep[] = [];
    const done = new Set<string>();
    const failed: string[] = [];
    const logIds: string[] = [];
    for (const row of planned.ready) {
      const place = row.item.place ? cleanPlace(row.item.place) : null;
      if (!row.item.trailId) {
        const trail = buildUserTrail({
          id: row.draft.trailId,
          ownerId: MOCK_USER_ID,
          name: row.item.name,
          region: place,
          points: [],
          distanceM: 0,
          gainM: 0,
          durationSeconds: 0,
          now: now.toISOString(),
        });
        io.addTrail(trail);
        io.pushTrail(trail);
      } else if (place) {
        // One of your trails without a place yet: it takes the one given here.
        const own = useTrailCache.getState().getTrail(row.item.trailId);
        if (own && own.source === 'user' && lacksPlace(own)) {
          const next = { ...own, region: place, updated_at: now.toISOString() };
          io.addTrail(next);
          io.pushTrail(next);
        }
      }
      const log = io.logPast(row.draft);
      if (!log) {
        failed.push(row.item.name);
        continue;
      }
      io.pushLog(log);
      logIds.push(log.id);
      done.add(row.item.key);
      if (row.rank) {
        steps.push({ trailId: log.trail_id, logId: log.id, bucket: row.rank, name: row.item.name });
      }
    }
    const kept = snapshot.filter((item) => !done.has(item.key));
    itemsRef.current = kept;
    setItems(kept);
    setUndo(null);
    setNotice(failed.length > 0 ? `Couldn't save ${failed[0]}.` : null);
    return { steps, saved: done.size, logIds, refused: false };
  }, []);

  const discard = useCallback(() => {
    setItems([]);
    setNotice(null);
    setUndo(null);
    setDefaultWhen({ kind: 'unset' });
  }, []);

  return {
    items,
    notice,
    undoName: undo?.item.name ?? null,
    defaultWhen,
    summary,
    line,
    statusFor,
    onDefaultWhen: setDefaultWhen,
    onAddTrail,
    onCreate,
    onUnavailable,
    onRemove,
    onUndoRemove,
    onBucket,
    onRankAgain,
    onKeep,
    onWhen,
    onPatch,
    commit,
    discard,
  };
}
