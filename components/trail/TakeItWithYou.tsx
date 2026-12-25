import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { SharePlanSheet } from '@/components/trail/SharePlanSheet';
import { useColors } from '@/hooks/useColors';
import { cardStyle, fonts } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

/** Your plan for someone at home. */
export function TakeItWithYou({
  trail,
  distanceKm,
  gainM,
  seconds,
}: {
  trail: Trail;
  distanceKm: number | null;
  gainM: number | null;
  seconds: number | null;
}) {
  const c = useColors();
  const [planning, setPlanning] = useState(false);

  const button = (label: string, a11yLabel: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg, borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.7 : 1 })}
    >
      <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={[cardStyle(c), { gap: 12 }]}>
      <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 17 }}>
        Tell someone your plan
      </Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {button('Share plan', 'Share your plan with someone', () => setPlanning(true))}
      </View>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 }}>
        Tell someone when you start and when you’ll be back.
      </Text>
      <SharePlanSheet trail={trail} distanceKm={distanceKm} gainM={gainM} seconds={seconds} open={planning} onClose={() => setPlanning(false)} />
    </View>
  );
}
