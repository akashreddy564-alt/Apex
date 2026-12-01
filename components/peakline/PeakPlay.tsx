import { Pressable, Text, View } from 'react-native';

import { ShareBar } from '@/components/daily/ShareBar';
import { INK, SAGE } from '@/components/daily/theme';
import { PressScale } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import type { usePeakLine } from '@/hooks/usePeakLine';
import { dayLabel, puzzleNumber } from '@/lib/daily/date';
import { MAX_ELEV, sharePeakLine } from '@/lib/peakline/puzzle';
import { fonts, numericStyle } from '@/theme/tokens';

type Game = ReturnType<typeof usePeakLine>;

const MILES = ['0', '0.4', '0.8', '1.2', '1.6', '2'];

export function PeakPlay({ game }: { game: Game }) {
  const c = useColors();
  const eyebrow = `${dayLabel(game.today)} · #${puzzleNumber(game.today)} · streak ${game.streak}`;
  const reads = game.best ?? game.reads;

  return (
    <View style={{ flex: 1, paddingHorizontal: 16, paddingTop: 12, gap: 14 }}>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>{eyebrow}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <Text style={{ color: c.fg, fontSize: 32, ...numericStyle('semibold') }}>{reads}</Text>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginBottom: 6 }}>{game.done ? 'readings' : 'readings so far'}</Text>
      </View>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>
        {game.done ? 'Ridge pinned. Next line at midnight.' : 'Set a reading. Each station comes back higher, lower, or on.'}
      </Text>
      {game.done && game.readings == null ? (
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>Today’s line is in. The heights stay off this card.</Text>
      ) : (
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
          {game.heights.map((height, index) => {
            const reading = game.readings?.[index];
            const locked = reading === 'on' || game.done;
            const bar = 18 + (height / MAX_ELEV) * 84;
            const word = reading === 'higher' ? 'Higher' : reading === 'lower' ? 'Lower' : reading === 'on' ? 'On' : ' ';
            return (
              <View key={MILES[index]} style={{ flex: 1, alignItems: 'center' }}>
                <Text style={{ color: reading === 'on' ? SAGE : c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 11, height: 16, lineHeight: 16 }}>
                  {word}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Mile ${MILES[index]}, raise`}
                  disabled={locked}
                  onPress={() => game.nudge(index, 1)}
                  style={{ minWidth: 36, height: 32, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ color: locked ? c.fgFaint : c.fg, fontFamily: fonts.uiSemibold, fontSize: 18 }}>+</Text>
                </Pressable>
                <View style={{ height: 110, width: '100%', justifyContent: 'flex-end', alignItems: 'center' }}>
                  <View style={{ width: '70%', height: bar, borderRadius: 6, backgroundColor: locked ? SAGE : c.raised }} />
                </View>
                <Text style={{ color: c.fg, fontSize: 13, height: 18, lineHeight: 18, ...numericStyle('semibold') }}>{height}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Mile ${MILES[index]}, lower`}
                  disabled={locked}
                  onPress={() => game.nudge(index, -1)}
                  style={{ minWidth: 36, height: 32, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ color: locked ? c.fgFaint : c.fg, fontFamily: fonts.uiSemibold, fontSize: 18 }}>−</Text>
                </Pressable>
                <Text style={{ color: c.fgFaint, fontFamily: fonts.mono, fontSize: 10, height: 14, lineHeight: 14 }}>{MILES[index]}</Text>
              </View>
            );
          })}
        </View>
      )}
      {game.done ? (
        <ShareBar message={sharePeakLine(game.today, reads, game.streak)} again="Read again" onAgain={game.replay} />
      ) : (
        <PressScale
          accessibilityRole="button"
          accessibilityLabel="Take a reading"
          onPress={game.commit}
          style={{ alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: SAGE, minHeight: 48 }}
        >
          <Text style={{ color: INK, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Take a reading</Text>
        </PressScale>
      )}
    </View>
  );
}
