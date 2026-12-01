import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { SAGE } from '@/components/daily/theme';
import { useColors } from '@/hooks/useColors';
import { useToday } from '@/hooks/useDaily';
import { dayLabel, puzzleNumber } from '@/lib/daily/date';
import type { GameId } from '@/lib/daily/record';
import { useDailyHydrated, useDailyStore } from '@/stores/dailyStore';
import { fonts } from '@/theme/tokens';

const ROWS: { id: GameId; title: string; blurb: string; href: '/switchback' | '/pace' | '/peakline' }[] = [
  { id: 'switchback', title: 'Switchback', blurb: 'Rebuild the profile', href: '/switchback' },
  { id: 'pace', title: 'Pace', blurb: 'Plan the daylight', href: '/pace' },
  { id: 'peakline', title: 'Peak Line', blurb: 'Survey the ridge', href: '/peakline' },
];

function status(id: GameId, score: number | undefined, draft: boolean): string {
  if (score == null) return draft ? 'In progress' : 'Not played';
  if (id === 'pace') return `${score} min of light`;
  if (id === 'peakline') return `${score} readings`;
  return `${score} moves`;
}

/** The three prototypes, one list. Today's puzzle only. */
export default function DailyScreen() {
  const c = useColors();
  const router = useRouter();
  const today = useToday();
  const ready = useDailyHydrated();
  const games = useDailyStore((state) => state.games);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingHorizontal: 16, paddingTop: 16, gap: 8 }}>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>
        {dayLabel(today).toUpperCase()} · #{puzzleNumber(today)} · PROTOTYPE
      </Text>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginBottom: 8 }}>
        Three games. One a day. Pick one to play.
      </Text>
      {ROWS.map((row) => {
        const record = games[row.id];
        const line = status(row.id, ready ? record.days[today] : undefined, Boolean(ready && record.draft?.date === today));
        return (
          <Pressable
            key={row.id}
            accessibilityRole="button"
            accessibilityLabel={`${row.title}. ${row.blurb}. ${line}`}
            onPress={() => router.push(row.href)}
            style={({ pressed }) => ({
              minHeight: 72,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: c.border,
              backgroundColor: c.surface,
              paddingHorizontal: 14,
              paddingVertical: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: SAGE }} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{row.title}</Text>
              <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>
                {row.blurb} · {line}
              </Text>
            </View>
            <ChevronRight size={18} strokeWidth={1.75} color={c.fgFaint} />
          </Pressable>
        );
      })}
    </View>
  );
}
