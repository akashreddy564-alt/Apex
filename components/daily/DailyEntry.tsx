import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { useToday } from '@/hooks/useDaily';
import { GAME_IDS } from '@/lib/daily/record';
import { useDailyHydrated, useDailyStore } from '@/stores/dailyStore';
import { fonts } from '@/theme/tokens';

import { SAGE } from './theme';

/** One Home row. Opens the picker for the three prototypes. */
export function DailyEntry() {
  const c = useColors();
  const router = useRouter();
  const today = useToday();
  const ready = useDailyHydrated();
  const games = useDailyStore((state) => state.games);
  const solved = ready ? GAME_IDS.filter((id) => games[id].days[today] != null).length : 0;
  const detail = solved > 0 ? `${solved} of 3 played today` : 'Switchback, Pace, Peak Line';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Daily games, prototype. ${detail}`}
      onPress={() => router.push('/daily')}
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
          borderColor: SAGE,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View style={{ width: 14, height: 2, backgroundColor: SAGE, borderRadius: 1 }} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.fg, fontFamily: fonts.uiMedium, fontSize: 15 }} numberOfLines={1}>
          Daily games (prototype)
        </Text>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }} numberOfLines={1}>
          {detail}
        </Text>
      </View>
      <ChevronRight size={18} strokeWidth={1.75} color={c.fgFaint} />
    </Pressable>
  );
}
