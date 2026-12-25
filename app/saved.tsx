import { useEffect } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SaveTrailRow } from '@/components/trail/SaveTrailRow';
import { useColors } from '@/hooks/useColors';
import { useOpenTrail } from '@/hooks/useOpenTrail';
import { fetchCatalogTrails } from '@/lib/catalogRemote';
import { canSaveMaps } from '@/lib/offlineMapFiles';
import { megabytes } from '@/lib/offlineTiles';
import { useOfflineMaps } from '@/stores/offlineMapsStore';
import { useSavedTrails } from '@/stores/savedTrailsStore';
import { useTrailCache } from '@/stores/trailCache';
import { fonts, tabletColumn } from '@/theme/tokens';

/** Every trail saved for later, and every map saved for no signal. */
export default function SavedScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const saved = useSavedTrails((s) => s.saved);
  const toggle = useSavedTrails((s) => s.toggle);
  // Not the one that came down by itself for a hike under way.
  const allMaps = useOfflineMaps((s) => s.maps);
  const maps = allMaps.filter((map) => !map.forHike);
  const remove = useOfflineMaps((s) => s.remove);
  const trails = useTrailCache((s) => s.trails);
  const { open, opening, failed } = useOpenTrail();

  const missing = saved.filter(({ trailId }) => !trails.some((trail) => trail.id === trailId)).map(({ trailId }) => trailId).join();
  useEffect(() => {
    if (missing) void fetchCatalogTrails(missing.split(',')).catch(() => undefined);
  }, [missing]);

  const heading = (text: string) => (
    <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 17 }}>
      {text}
    </Text>
  );
  const note = (text: string) => <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 }}>{text}</Text>;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={[tabletColumn, { padding: 16, paddingBottom: insets.bottom + 32, gap: 28 }]}>
      <View style={{ gap: 10 }}>
        {heading('For later')}
        {saved.length === 0 ? note('Tap the bookmark on any trail to keep it here.') : null}
        {saved.map(({ trailId, name, region }) => (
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
      {canSaveMaps ? (
        <View style={{ gap: 10 }}>
          {heading('Maps for no signal')}
          {maps.length === 0 ? note('Open a trail and tap Offline map. The map then works with no signal.') : null}
          {maps.map(({ trailId, trail, bytes }) => (
            <View key={trailId} style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.raised }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${trail.name}, map saved, ${megabytes(bytes)}`}
                onPress={() => open(trailId)}
                style={({ pressed }) => ({ flex: 1, minHeight: 60, justifyContent: 'center', paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}
              >
                <Text numberOfLines={2} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{trail.name}</Text>
                <Text numberOfLines={1} style={{ marginTop: 2, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>{`${trail.region} · ${megabytes(bytes)}`}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Delete the saved map of ${trail.name}`} hitSlop={6} onPress={() => remove(trailId)} style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 14 }}>
                <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 14 }}>Delete</Text>
              </Pressable>
            </View>
          ))}
          {maps.length > 0 ? (
            <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 11, lineHeight: 15 }}>
              Map services and data available from U.S. Geological Survey, National Geospatial Program.
            </Text>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}
