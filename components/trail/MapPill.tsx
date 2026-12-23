import { Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

/** A button that floats on a map. */
export function MapPill({ label, a11yLabel, onPress, style }: { label: string; a11yLabel?: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel ?? label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        {
          height: 40,
          paddingHorizontal: 15,
          borderRadius: 20,
          justifyContent: 'center',
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.border,
          opacity: pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      <Text maxFontSizeMultiplier={1.3} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 14 }}>
        {label}
      </Text>
    </Pressable>
  );
}
