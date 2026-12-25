import { useEffect, useState } from 'react';
import { AppState, Linking, Platform, Pressable, Switch, Text, View } from 'react-native';

import { Eyebrow } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { askForFullAccess, notificationAccess, type NotificationAccess } from '@/lib/nudgeScheduler';
import { useSettings } from '@/stores/settingsStore';
import { cardStyle, fonts } from '@/theme/tokens';

/** Off by default. Turning it on asks for notifications: a warning you can't hear isn't one. */
export function TrailGuideRow() {
  const c = useColors();
  const on = useSettings((s) => s.trailGuide);
  const setOn = useSettings((s) => s.setTrailGuide);
  const [access, setAccess] = useState<NotificationAccess | null>(null);

  useEffect(() => {
    if (!on) return;
    let live = true;
    const check = () =>
      void notificationAccess()
        .then((next) => live && setAccess(next))
        .catch(() => undefined);
    check();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => {
      live = false;
      sub.remove();
    };
  }, [on]);

  const change = (next: boolean) => {
    setOn(next);
    if (next) void askForFullAccess().then(setAccess).catch(() => undefined);
  };
  const silent = on && Platform.OS !== 'web' && access !== null && access !== 'full';

  return (
    <View style={[cardStyle(c), { marginBottom: 16, gap: 10 }]}>
      <Eyebrow>Recording</Eyebrow>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>On-trail guide (testing)</Text>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, lineHeight: 18, marginTop: 2 }}>
            A live map, what’s left, and a warning if you leave the trail. Save the trail’s map first if there’s no signal there. Don’t rely on it to find your way.
          </Text>
        </View>
        <Switch accessibilityLabel="On-trail guide" value={on} onValueChange={change} trackColor={{ true: c.accent, false: c.raised }} />
      </View>
      {silent ? (
        <Pressable accessibilityRole="button" onPress={() => void Linking.openSettings()} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
          <Text style={{ color: c.climb, fontFamily: fonts.uiMedium, fontSize: 13, lineHeight: 18 }}>
            Notifications are off or quiet, so you won’t hear a warning with the screen locked. Turn them on in Settings.
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
