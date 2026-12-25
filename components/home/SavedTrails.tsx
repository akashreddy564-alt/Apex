import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';

import { SaveTrailRow } from '@/components/trail/SaveTrailRow';
import { useColors } from '@/hooks/useColors';
import { useOpenTrail } from '@/hooks/useOpenTrail';
import { fetchCatalogTrails } from '@/lib/catalogRemote';
import { useRankingStore } from '@/stores/rankingStore';
import { useSavedTrails } from '@/stores/savedTrailsStore';
import { useTrailCache } from '@/stores/trailCache';
import { fonts } from '@/theme/tokens';

const SHOWN = 3;

/** Trails saved for later, newest first, until they're hiked. Nothing when there are none. */
export function SavedTrails() {
  const c = useColors();
  const router = useRouter();
  const saved = useSavedTrails((s) => s.saved);
  const toggle = useSavedTrails((s) => s.toggle);
  const trails = useTrailCache((s) => s.trails);
  const logs = useTrailCache((s) => s.logs);
  const rankings = useRankingStore((s) => s.rankings);
  const { open, opening, failed } = useOpenTrail();

  const waiting = saved
    .filter(({ trailId }) => !logs.some((log) => log.trail_id === trailId) && !rankings.some((row) => row.trail_id === trailId))
    .slice(0, SHOWN);
  const missing = waiting.filter(({ trailId }) => !trails.some((trail) => trail.id === trailId)).map(({ trailId }) => trailId).join();
  useEffect(() => {
    if (missing) void fetchCatalogTrails(missing.split(',')).catch(() => undefined);
  }, [missing]);

  if (waiting.length === 0) return null;
  return (
    <View style={{ marginHorizontal: 16, marginTop: 18, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text accessibilityRole="header" style={{ flex: 1, color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>
          Saved for later
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="See all saved trails" hitSlop={12} onPress={() => router.push('/saved')}>
          <Text style={{ color: c.accent, fontFamily: fonts.uiSemibold, fontSize: 14 }}>See all</Text>
        </Pressable>
      </View>
      {waiting.map(({ trailId, name, region }) => (
        <SaveTrailRow
          key={trailId}
          name={name}
          place={opening === trailId ? 'Opening…' : region}
          trail={trails.find((trail) => trail.id === trailId)}
          saved
          onSave={() => toggle({ trailId, name, region })}
          onOpen={() => open(trailId)}
          problem={failed === trailId ? 'Couldn’t open this trail. Try again.' : null}
        />
      ))}
    </View>
  );
}
