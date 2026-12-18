import { MapPin } from 'lucide-react-native';
import { ScrollView, Text, View } from 'react-native';

import { ContourLoader, PressScale, haptics } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

interface SearchChipProps {
  label: string;
  /** Given for a filter; without it the chip is something to tap once. */
  on?: boolean;
  pin?: boolean;
  busy?: boolean;
  onPress: () => void;
}

/** Same look as the Rankings chips. */
export function SearchChip({ label, on, pin, busy = false, onPress }: SearchChipProps) {
  const c = useColors();
  return (
    <PressScale
      to={0.94}
      haptic={false}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={on === undefined ? { busy } : { selected: on }}
      disabled={busy}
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
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: 13,
          paddingVertical: 6,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: on ? c.fg : c.raised,
          backgroundColor: on ? c.fg : c.surface,
        }}
      >
        {/* The same size either way, so the chip doesn't change width. */}
        {pin ? (
          <View style={{ width: 14, height: 14, alignItems: 'center', justifyContent: 'center' }}>
            {busy ? <ContourLoader size="sm" color={c.climb} /> : <MapPin size={14} strokeWidth={2.2} color={c.climb} />}
          </View>
        ) : null}
        <Text style={{ color: on ? c.bg : c.fg2, fontFamily: fonts.uiMedium, fontSize: 13 }}>{label}</Text>
      </View>
    </PressScale>
  );
}

/** Chips on one line that scrolls sideways, like a trail app's filter row. */
export function ChipRow({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      // Out to the screen's edges, so a chip cut off at the side says there are more.
      style={{ marginHorizontal: -14, paddingTop: 10 }}
      contentContainerStyle={{ columnGap: 8, paddingHorizontal: 14 }}
    >
      {children}
    </ScrollView>
  );
}
