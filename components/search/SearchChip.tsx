import { Text, View } from 'react-native';

import { PressScale, haptics } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

/** A filter when `on` is given, else a search to tap. Same look as the Rankings chips. */
export function SearchChip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <PressScale
      to={0.94}
      haptic={false}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={on === undefined ? undefined : { selected: on }}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      // 44 to touch; the pill inside keeps the size of the app's other chips.
      style={{ minHeight: 44, justifyContent: 'center' }}
    >
      <View
        style={{
          minHeight: 36,
          justifyContent: 'center',
          paddingHorizontal: 13,
          paddingVertical: 6,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: on ? c.fg : c.raised,
          backgroundColor: on ? c.fg : c.surface,
        }}
      >
        <Text style={{ color: on ? c.bg : c.fg2, fontFamily: fonts.uiMedium, fontSize: 13 }}>{label}</Text>
      </View>
    </PressScale>
  );
}

/** Chips side by side, on a second line when the text is large. */
export function ChipRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, paddingTop: 10 }}>{children}</View>;
}
