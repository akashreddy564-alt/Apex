import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { useDailyGame } from '@/hooks/useDaily';
import { puzzleNumber } from '@/lib/daily/date';
import { buildPuzzle, formatTime } from '@/lib/trailwords/puzzle';
import { withAlpha } from '@/theme/color';
import { fonts } from '@/theme/tokens';

/** Home's daily game card: a corner of today's grid, then where you stand. */
export function TrailWordsCard() {
  const c = useColors();
  const router = useRouter();
  const game = useDailyGame('trailwords');
  const puzzle = useMemo(() => buildPuzzle(game.today), [game.today]);
  const solved = game.best != null;
  const corner = puzzle.grid.slice(0, 4).map((row) => row.slice(0, 4));
  const line = solved ? `Solved in ${formatTime(game.best!)}` : `Find ${puzzle.words.length} hidden trail words`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Trail Words number ${puzzleNumber(game.today)}. ${line}. ${game.streak} day streak.`}
      onPress={() => router.push('/trailwords')}
      style={({ pressed }) => ({
        marginHorizontal: 16,
        marginTop: 12,
        borderRadius: 22,
        backgroundColor: c.surface,
        borderWidth: 1,
        borderColor: c.raised,
        padding: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        opacity: pressed ? 0.9 : 1,
      })}
    >
      <View style={{ borderRadius: 12, backgroundColor: c.fg, padding: 6, gap: 2 }}>
        {corner.map((row, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: 2 }}>
            {row.map((ch, col) => (
              <View key={col} style={{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center', borderRadius: 5, backgroundColor: r === col ? c.accent : 'transparent' }}>
                <Text style={{ color: r === col ? c.onAccent : withAlpha(c.bg, 0.85), fontFamily: fonts.uiSemibold, fontSize: 11 }}>{ch}</Text>
              </View>
            ))}
          </View>
        ))}
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>
          DAILY GAME · #{puzzleNumber(game.today)}
        </Text>
        <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 19 }}>Trail Words</Text>
        <Text style={{ color: solved ? c.streak : c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>{line}</Text>
        <Text style={{ color: c.climb, fontFamily: fonts.uiSemibold, fontSize: 13 }}>{game.streak} day streak</Text>
      </View>
    </Pressable>
  );
}
