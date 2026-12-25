import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { GpxPanel, hasGpx } from '@/components/trail/GpxPanel';
import { SharePlanSheet } from '@/components/trail/SharePlanSheet';
import { useColors } from '@/hooks/useColors';
import { cardStyle, fonts } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

/** The trail as a file for a watch or another map app, and your plan for someone at home. */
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
  const [sending, setSending] = useState(false);
  const canSend = hasGpx(trail);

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
        Take it with you
      </Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {canSend ? button('Send to watch', 'Send this trail to a watch or another app', () => setSending(true)) : null}
        {button('Share plan', 'Share your plan with someone', () => setPlanning(true))}
      </View>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 }}>
        {canSend ? 'Send the route to a watch or another map app, and your plan to someone at home.' : 'Tell someone when you start and when you’ll be back.'}
      </Text>
      {canSend ? <GpxPanel trail={trail} open={sending} onClose={() => setSending(false)} /> : null}
      <SharePlanSheet trail={trail} distanceKm={distanceKm} gainM={gainM} seconds={seconds} open={planning} onClose={() => setPlanning(false)} />
    </View>
  );
}
