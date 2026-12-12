import { useMemo } from 'react';
import { View } from 'react-native';

import { Eyebrow, Skeleton } from '@/components/motion';
import { TrailCoverCard } from '@/components/trail/TrailCoverCard';
import { useTrailOwnerLabels } from '@/hooks/useTrailOwnerLabel';
import { useTrailsReady } from '@/hooks/useTrailsReady';
import { CATALOG_TRAILS } from '@/lib/catalog';
import { describePlacement, placementScoreLabel } from '@/lib/ranking';
import { trailCover } from '@/lib/trailCover';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';

const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;

/** The trails bundled with the app, chosen by hand, in their own order. */
export function CuratedTrails({ onOpen }: { onOpen: (id: string) => void }) {
  const trails = useTrailCache((s) => s.trails);
  const logs = useTrailCache((s) => s.logs);
  const rankings = useRankingStore((s) => s.rankings);
  const ownerLabel = useTrailOwnerLabels();
  const ready = useTrailsReady();
  // Trails a hiker made or ranked are found by typing, never pushed above Angels Landing.
  const featured = useMemo(() => {
    const byId = new Map(trails.map((t) => [t.id, t]));
    return CATALOG_TRAILS.map((t) => byId.get(t.id) ?? t);
  }, [trails]);

  return (
    <View style={{ paddingTop: 22 }}>
      <Eyebrow>{ready ? `${featured.length} popular trails` : 'Loading trails'}</Eyebrow>
      <View style={{ gap: 12, paddingTop: 12 }}>
        {!ready ? <Skeleton shape="card" count={3} /> : null}
        {(ready ? featured : []).map((trail, index) => {
          const placement = describePlacement(rankings, trail.id);
          return (
            <TrailCoverCard
              key={trail.id}
              trail={trail}
              index={index}
              addedBy={ownerLabel(trail)}
              cover={trailCover(trail.id, trail.path, logs, MAPBOX_TOKEN)}
              top={placement?.ordinal === 1 && placement.ranking.bucket === 'loved'}
              score={placement ? placementScoreLabel(placement.ranking.bucket, placement.count, placement.score) : null}
              onPress={() => onOpen(trail.id)}
            />
          );
        })}
      </View>
    </View>
  );
}
