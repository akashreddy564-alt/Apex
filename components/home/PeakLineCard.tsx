import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Mountain } from '@/components/peakline/Mountain';
import { SAGE } from '@/components/daily/theme';
import { useColors } from '@/hooks/useColors';
import { useDailyGame } from '@/hooks/useDaily';
import { usePeakField } from '@/hooks/usePeakField';
import { puzzleNumber } from '@/lib/daily/date';
import { formatStanding } from '@/lib/peakline/field';
import { fonts, numericStyle } from '@/theme/tokens';

const MARK = [2, 4, 8, 12, 7, 3];

/** Home's daily card. The silhouette is a mark, not today's answer. */
export function PeakLineCard() {
  const c = useColors();
  const router = useRouter();
  const game = useDailyGame('peakline');
  const field = usePeakField(game.today, game.best);
  const [width, setWidth] = useState(0);
  const played = game.best != null;
  const line = played ? formatStanding(field) : `${field.players} hikers played today`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Peak Line number ${puzzleNumber(game.today)}. ${line}. Streak ${game.streak}.`}
      onPress={() => router.push('/peakline')}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={({ pressed }) => ({
        marginHorizontal: 16,
        marginTop: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
        overflow: 'hidden',
        opacity: pressed ? 0.9 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 132, height: 108, overflow: 'hidden', flexShrink: 0 }}>
          {width > 0 ? <Mountain heights={MARK} readings={null} cue={0} won={false} width={132} height={108} breathe quiet /> : null}
        </View>
        <View style={{ flex: 1, paddingLeft: 12, paddingRight: 14, paddingVertical: 12, gap: 4 }}>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>PEAK LINE · #{puzzleNumber(game.today)}</Text>
          <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>
            {played ? `${game.best} readings` : 'Raise today’s ridge'}
          </Text>
          <Text style={{ color: played ? SAGE : c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }} numberOfLines={2}>
            {line}
          </Text>
          <Text style={{ color: c.fg, fontSize: 13, ...numericStyle('medium') }}>{game.streak} day streak</Text>
        </View>
      </View>
    </Pressable>
  );
}
