import { Linking, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/social/Buttons';
import { useColors } from '@/hooks/useColors';
import { APP_STORE_URL, APP_STORE_WEB_URL } from '@/lib/updateGate';
import { displayXL, fonts, tabletColumn } from '@/theme/tokens';

import { Goat } from './Goat';

/** Covers the whole app until this build is updated (042). The only way on is the App Store. */
export function UpdateRequired() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const open = () => {
    Linking.openURL(APP_STORE_URL).catch(() => Linking.openURL(APP_STORE_WEB_URL).catch(() => undefined));
  };
  return (
    <Animated.View
      entering={FadeIn.duration(220)}
      accessibilityViewIsModal
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 1000,
        backgroundColor: c.bg,
        paddingTop: insets.top + 24,
        paddingBottom: insets.bottom + 20,
        paddingHorizontal: 24,
      }}
    >
      <View style={[{ flex: 1, justifyContent: 'center', alignItems: 'center' }, tabletColumn]}>
        <Goat size={200} />
        <Text
          accessibilityRole="header"
          style={[displayXL, { color: c.fg, textAlign: 'center', marginTop: 28 }]}
        >
          Time to update Apex
        </Text>
        <Text
          style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: 12 }}
        >
          This version is out of date. Update to keep hiking with the newest Apex. Your hikes and lists are saved.
        </Text>
      </View>
      <View style={tabletColumn}>
        <PrimaryButton label="Update on the App Store" onPress={open} />
      </View>
    </Animated.View>
  );
}
