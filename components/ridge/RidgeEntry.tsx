import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useColors } from '@/hooks/useColors';
import { useRidgeSummary } from '@/hooks/useRidge';
import { weekdayName } from '@/lib/ridge/date';
import { formatRidgeTime } from '@/lib/ridge/stats';
import { fonts } from '@/theme/tokens';

import { RIDGE_SAGE } from './RidgeBoard';

/** One row on Home. Solved, it shows the time and the streak. Otherwise, today's spec. */
export function RidgeEntry() {
  const c = useColors();
  const router = useRouter();
  const { today, name, best, streak, ready } = useRidgeSummary();
  const detail =
    ready && best != null ? `${formatRidgeTime(best)} · streak ${streak}` : `${weekdayName(today)} · ${name}`;
  const spoken =
    ready && best != null
      ? `Ridge, solved in ${formatRidgeTime(best)}, streak ${streak}`
      : `Ridge, ${weekdayName(today)}, ${name}. Opens today's route.`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken}
      onPress={() => router.push('/ridge')}
      style={({ pressed }) => ({
        marginHorizontal: 16,
        marginTop: 12,
        minHeight: 56,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: c.border,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Path d="M2 14 L6 8 L10 11 L16 3" stroke={RIDGE_SAGE} strokeWidth={1.75} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>RIDGE</Text>
        <Text style={{ color: c.fg, fontFamily: fonts.uiMedium, fontSize: 15, marginTop: 2 }} numberOfLines={1}>
          {detail}
        </Text>
      </View>
      <ChevronRight size={18} strokeWidth={1.75} color={c.fgFaint} />
    </Pressable>
  );
}
