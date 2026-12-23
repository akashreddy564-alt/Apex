import { Text, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { formatDistance, formatElevation } from '@/lib/format';
import { offTrailText } from '@/lib/offTrailText';
import type { GuideView } from '@/lib/trailGuide';
import { cardStyle, fonts, numericStyle } from '@/theme/tokens';

/** Over the map while you're off the trail. */
export function OffTrailBanner({ off }: { off: NonNullable<GuideView['off']> }) {
  const c = useColors();
  const { title, body } = offTrailText(off);
  return (
    <View accessible accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: c.accent }}>
      <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{title}</Text>
      <Text style={{ color: c.onAccent, fontFamily: fonts.ui, fontSize: 14, marginTop: 2 }}>{body}</Text>
    </View>
  );
}

/** What's left to the next stop and to the end, or why that isn't known. */
export function GuidePanel({ view }: { view: GuideView }) {
  const c = useColors();
  if (!view.left) {
    if (view.status === 'off') return null;
    return (
      <Text style={{ marginBottom: 14, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>
        {view.status === 'waiting' ? 'Distance left shows once you’re on the trail.' : 'Distance left shows once you’re moving.'}
      </Text>
    );
  }
  const row = (label: string, distanceM: number, climbM: number | null) => (
    <View key={label} accessible accessibilityLabel={`${label}: ${formatDistance(distanceM / 1000)}${climbM !== null ? `, ${formatElevation(climbM)} of climb` : ''} to go`}>
      <Text numberOfLines={1} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>
        {label}
      </Text>
      <View style={{ flexDirection: 'row', gap: 16, marginTop: 2, alignItems: 'baseline' }}>
        <Text style={{ color: c.distance, fontSize: 24, ...numericStyle('semibold') }}>{formatDistance(distanceM / 1000)}</Text>
        {climbM !== null ? (
          <Text style={{ color: c.climb, fontSize: 24, ...numericStyle('semibold') }}>
            {formatElevation(climbM)}
            <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}> climb</Text>
          </Text>
        ) : null}
      </View>
    </View>
  );
  return (
    <View style={[cardStyle(c), { marginBottom: 18, gap: 14 }]}>
      {view.next ? row(`Next: ${view.next.name}`, view.next.distanceM, view.next.climbM) : null}
      {row(view.left.label, view.left.distanceM, view.left.climbM)}
    </View>
  );
}
