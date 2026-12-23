import { Plus } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { useNearbyTrails } from '@/hooks/useNearbyTrails';
import { APEX_PICKS } from '@/lib/homeNearby';
import type { BacklogItem } from '@/lib/pastBacklog';
import { awayLabel } from '@/lib/trailSearchRules';
import { useTrailCache } from '@/stores/trailCache';
import { fonts } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

/**
 * Trails to tap on the Past hikes screen, so it never opens blank: the same
 * ones as Home's nearby row, or well-known ones when location isn't allowed
 * (this never asks). Leaves out what's already in the batch or the log.
 */
export function PastHikeSuggestions({ items, onAdd }: { items: BacklogItem[]; onAdd: (trailId: string) => void }) {
  const c = useColors();
  const { picks } = useNearbyTrails();
  // Also what a hiker gets when nothing is near them, so go by the list itself.
  const anywhere = picks?.title === APEX_PICKS.title;
  const logs = useTrailCache((s) => s.logs);
  const cards = useMemo(() => {
    const taken = new Set([...items.map((item) => item.trailId), ...logs.map((log) => log.trail_id)]);
    return (picks?.cards ?? []).filter(({ trail }) => !taken.has(trail.id));
  }, [items, logs, picks]);

  const add = (trail: Trail) => {
    // Adding looks the trail up on the phone; make sure it's there.
    const cache = useTrailCache.getState();
    if (!cache.trails.some((t) => t.id === trail.id)) cache.rememberTrails([trail]);
    onAdd(trail.id);
  };

  return (
    <View style={{ marginTop: 26 }}>
      {cards.length > 0 ? (
        <>
          <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>
            Hiked any of these?
          </Text>
          <Text style={{ marginTop: 3, marginBottom: 6, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 }}>
            {anywhere ? 'Well-known trails. Tap to add one.' : 'Trails near you. Tap to add one.'}
          </Text>
          {cards.map(({ trail, awayM }) => {
            const detail = [trail.region, awayLabel(awayM)].filter(Boolean).join(' · ');
            return (
              <Pressable
                key={trail.id}
                accessibilityRole="button"
                accessibilityLabel={`Add ${trail.name}, ${detail}`}
                onPress={() => add(trail)}
                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
              >
                <View style={{ minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.raised }}>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{trail.name}</Text>
                    <Text numberOfLines={1} style={{ marginTop: 2, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>{detail}</Text>
                  </View>
                  <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}>
                    <Plus size={17} strokeWidth={2.2} color={c.fg} />
                  </View>
                </View>
              </Pressable>
            );
          })}
        </>
      ) : null}
      <Text style={{ marginTop: cards.length > 0 ? 16 : 0, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 19 }}>
        Not here? Search every trail above, or type a name for your own.
      </Text>
    </View>
  );
}
