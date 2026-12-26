import { Pressable, Switch, Text, View } from 'react-native';

import { Eyebrow } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { useNotificationAccess } from '@/hooks/useNotificationAccess';
import { useSettings } from '@/stores/settingsStore';
import { cardStyle, fonts } from '@/theme/tokens';

/** Off unless turned on here. A warning you can't hear isn't one, so it says when notifications are quiet. */
export function TrailGuideRow() {
  const c = useColors();
  const on = useSettings((s) => s.trailGuide);
  const setOn = useSettings((s) => s.setTrailGuide);
  const { silent, ask } = useNotificationAccess(on);

  return (
    <View style={[cardStyle(c), { marginBottom: 16, gap: 10 }]}>
      <Eyebrow>Recording</Eyebrow>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>Guide me on the trail</Text>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, lineHeight: 18, marginTop: 2 }}>
            A live map, what’s left, and a warning if you leave the trail. If there’s no signal at the trailhead, save the trail’s map at home. It’s new and still being tested, and GPS and maps can be wrong, so watch the signs too.
          </Text>
        </View>
        <Switch
          accessibilityLabel="Guide me on the trail"
          value={on}
          onValueChange={(next) => {
            setOn(next);
            if (next && silent) ask();
          }}
          trackColor={{ true: c.accent, false: c.raised }}
        />
      </View>
      {silent ? (
        <Pressable accessibilityRole="button" onPress={ask} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
          <Text style={{ color: c.climb, fontFamily: fonts.uiMedium, fontSize: 13, lineHeight: 18 }}>
            Notifications are off or quiet, so you won’t hear a warning with the screen locked. Turn them on.
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
