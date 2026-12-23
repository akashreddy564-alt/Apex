import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { PressScale } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import type { Bucket } from '@/lib/ranking';
import type { CurrentPlace } from '@/lib/repeatHike';
import { withAlpha } from '@/theme/color';
import { fonts, numericStyle } from '@/theme/tokens';

/** You've hiked and ranked this one before: where it sits on your list now. */
export function KeepRankPlace({ place, trailId, trailName, bucket }: { place: CurrentPlace; trailId: string; trailName: string; bucket: Bucket }) {
  const c = useColors();
  const only = place.total === 1;
  return (
    <>
      <Animated.Text
        entering={FadeIn.duration(260)}
        accessibilityRole="header"
        maxFontSizeMultiplier={1.4}
        style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontWeight: 'normal', fontSize: 30, lineHeight: 34 }}
      >
        {only ? `You’ve already ranked ${trailName}` : `You have ${trailName} at #${place.rank} of ${place.total}`}
      </Animated.Text>
      <Text style={{ marginTop: 8, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15 }}>Still feel right?</Text>
      <Animated.View
        entering={FadeInDown.delay(60).duration(300)}
        style={{ marginTop: 22, borderRadius: 18, borderWidth: 1, borderColor: c.raised, backgroundColor: c.surface, overflow: 'hidden' }}
      >
        {place.rows.map((row, i) => {
          const mine = row.trailId === trailId;
          return (
            <View
              key={row.trailId}
              accessible
              accessibilityLabel={`Number ${row.rank}, ${row.name}, ${row.score.toFixed(1)}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                minHeight: mine ? 68 : 54,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderTopWidth: i === 0 ? 0 : 1,
                borderTopColor: c.raised,
                backgroundColor: mine ? withAlpha(c[bucket], 0.14) : undefined,
              }}
            >
              <Text style={{ minWidth: 30, fontSize: 14, color: c.fgMuted, ...numericStyle('medium') }}>#{row.rank}</Text>
              <Text
                numberOfLines={2}
                style={{ flex: 1, color: mine ? c.fg : c.fgMuted, fontFamily: mine ? fonts.uiSemibold : fonts.uiMedium, fontSize: mine ? 17 : 15 }}
              >
                {row.name}
              </Text>
              <Text style={{ fontSize: mine ? 17 : 15, color: mine ? c.fg : c.fgMuted, ...numericStyle('semibold') }}>{row.score.toFixed(1)}</Text>
            </View>
          );
        })}
      </Animated.View>
    </>
  );
}

/** Keep is the easy answer; ranking again is one tap away. */
export function KeepRankActions({ place, onKeep, onAgain }: { place: CurrentPlace; onKeep: () => void; onAgain: () => void }) {
  const c = useColors();
  const keep = place.total === 1 ? 'Keep my rating' : `Keep it at #${place.rank}`;
  return (
    <View style={{ paddingTop: 12, gap: 6 }}>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={keep}
        onPress={onKeep}
        style={{ minHeight: 54, borderRadius: 18, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{keep}</Text>
      </PressScale>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel="Rank it again"
        onPress={onAgain}
        style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ color: c.fg2, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Rank it again</Text>
      </PressScale>
    </View>
  );
}
