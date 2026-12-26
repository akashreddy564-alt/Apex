import { Pressable, Text, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { useNotificationAccess } from '@/hooks/useNotificationAccess';
import { formatDistance, formatElevation } from '@/lib/format';
import { offDistance, offTrailText } from '@/lib/offTrailText';
import type { GuideView } from '@/lib/trailGuide';
import { cardStyle, fonts, numericStyle } from '@/theme/tokens';

/** Over the map while you're off the trail. */
export function OffTrailBanner({ off, onStop }: { off: NonNullable<GuideView['off']>; onStop?: () => void }) {
  const c = useColors();
  const { title, body } = offTrailText(off);
  return (
    <View style={{ borderRadius: 16, paddingLeft: 16, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.accent }}>
      <View accessible accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ flex: 1, paddingVertical: 12 }}>
        <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{title}</Text>
        <Text style={{ color: c.onAccent, fontFamily: fonts.ui, fontSize: 14, marginTop: 2 }}>{body}</Text>
      </View>
      {onStop ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Stop off-trail warnings for this hike" onPress={onStop} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, opacity: pressed ? 0.6 : 1 })}>
          <Text style={{ color: c.onAccent, fontFamily: fonts.uiMedium, fontSize: 14, textDecorationLine: 'underline' }}>Stop warnings</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** One line with the thing to tap to change it. */
function GuideNote({ text, action, onPress }: { text: string; action: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${text} ${action}`} onPress={onPress} style={({ pressed }) => ({ marginBottom: 10, minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 }}>
        {text} <Text style={{ color: c.accent, fontFamily: fonts.uiSemibold }}>{action}</Text>
      </Text>
    </Pressable>
  );
}

/** Why a warning might not reach you, over what's left. */
export function GuideNotes({ muted, onUnmute }: { muted: boolean; onUnmute: () => void }) {
  const { silent, ask } = useNotificationAccess(!muted);
  if (muted) return <GuideNote text="Off-trail warnings are off for this hike." action="Turn on" onPress={onUnmute} />;
  if (silent) return <GuideNote text="You won’t hear off-trail warnings with your phone locked." action="Turn on notifications" onPress={ask} />;
  return null;
}

/** What's left to the next stop and to the end, or why that isn't known. */
export function GuidePanel({ view }: { view: GuideView }) {
  const c = useColors();
  if (!view.left) {
    if (view.status === 'off') return null;
    const { toTrail } = view;
    const text = toTrail
      ? `The trail is ${offDistance(toTrail.distanceM)}${toTrail.toward ? ` ${toTrail.toward} of you` : ' away'}. Distance left shows once you’re on it.`
      : view.status === 'waiting' ? 'Distance left shows once you’re on the trail.' : 'Distance left shows once you’re moving.';
    return <Text style={{ marginBottom: 14, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 }}>{text}</Text>;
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
