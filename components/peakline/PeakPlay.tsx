import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';

import { ShareBar } from '@/components/daily/ShareBar';
import { sharePostcard } from '@/components/daily/sharePostcard';
import { SAGE } from '@/components/daily/theme';
import { useColors } from '@/hooks/useColors';
import { usePeakLine } from '@/hooks/usePeakLine';
import { usePeakField } from '@/hooks/usePeakField';
import { dayLabel, puzzleNumber } from '@/lib/daily/date';
import { formatStanding } from '@/lib/peakline/field';
import { MAX_ELEV, MIN_ELEV, sharePeakLine } from '@/lib/peakline/puzzle';
import { fonts, numericStyle } from '@/theme/tokens';

import { Mountain } from './Mountain';

type Game = ReturnType<typeof usePeakLine>;

const MARK = [4, 7, 10, 12, 8, 5];

export function PeakPostcard({
  number,
  reads,
  streak,
  width,
}: {
  number: number;
  reads: number;
  streak: number;
  width: number;
}) {
  return (
    <View style={{ width, backgroundColor: '#101614', borderRadius: 12, overflow: 'hidden', paddingBottom: 16 }}>
      <Mountain heights={MARK} readings={null} cue={0} won width={width} height={150} quiet />
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <Text style={{ color: '#F4F1EA', fontFamily: fonts.uiSemibold, fontSize: 20 }}>Peak Line #{number}</Text>
        <Text style={{ color: SAGE, fontSize: 18, marginTop: 6 }}>{'⛰️'.repeat(Math.max(1, Math.min(reads, 8)))}</Text>
        <Text style={{ color: '#F4F1EA', fontFamily: fonts.uiMedium, fontSize: 14, marginTop: 6 }}>
          {streak > 0 ? `🔥 ${streak}-day streak` : '🔥 day 1'}
        </Text>
      </View>
    </View>
  );
}

function Bars({ buckets, yours }: { buckets: readonly number[]; yours: number | null }) {
  const c = useColors();
  const max = Math.max(1, ...buckets);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 42 }}>
      {buckets.map((count, index) => {
        const on = yours != null && index === Math.min(7, Math.max(1, yours) - 1);
        return (
          <View key={index} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <View style={{ width: '100%', height: 4 + (count / max) * 28, borderRadius: 2, backgroundColor: on ? SAGE : c.raised }} />
            <Text style={{ color: c.fgFaint, fontFamily: fonts.mono, fontSize: 9 }}>{index === 7 ? '8+' : index + 1}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function PeakPlay({ game }: { game: Game }) {
  const c = useColors();
  const field = usePeakField(game.today, game.done ? (game.best ?? game.reads) : null);
  const [width, setWidth] = useState(0);
  const shot = useRef<View>(null);
  const reads = game.best ?? game.reads;
  const message = sharePeakLine(game.today, Math.max(1, reads), game.streak);
  const eyebrow = `${dayLabel(game.today)} · #${puzzleNumber(game.today)} · streak ${game.streak}`;

  const share = async () => {
    try {
      if (Platform.OS !== 'web' && shot.current && (await Sharing.isAvailableAsync())) {
        const uri = await captureRef(shot, { format: 'png', quality: 1, result: 'tmpfile' });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Peak Line' });
        return 'shared' as const;
      }
      return sharePostcard(message);
    } catch {
      return sharePostcard(message);
    }
  };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28, gap: 12 }} onLayout={(event) => setWidth(event.nativeEvent.layout.width - 32)}>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>{eyebrow}</Text>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>
        {game.done ? 'The flag is in. Next ridge at midnight.' : 'Sketch the ridge. Each station comes back higher, lower, or on.'}
      </Text>
      {width > 0 ? (
        <Mountain heights={game.done && game.readings == null ? MARK : game.heights} readings={game.readings} cue={game.reads} won={game.done} width={width} height={220} />
      ) : (
        <View style={{ height: 220 }} />
      )}
      {game.done ? null : (
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {game.heights.map((height, index) => {
            const reading = game.readings?.[index];
            const locked = reading === 'on' || game.done;
            const word = reading === 'higher' ? 'Higher' : reading === 'lower' ? 'Lower' : reading === 'on' ? 'On' : ' ';
            return (
              <View key={index} style={{ flex: 1, alignItems: 'center' }}>
                <Text style={{ height: 16, lineHeight: 16, color: reading === 'on' ? SAGE : c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 11 }}>{word}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={`Station ${index + 1}, raise`} disabled={locked} onPress={() => game.nudge(index, 1)} style={{ height: 32, justifyContent: 'center' }}>
                  <Text style={{ color: locked ? c.fgFaint : c.fg, fontFamily: fonts.uiSemibold, fontSize: 18 }}>+</Text>
                </Pressable>
                <Text style={{ color: c.fg, fontSize: 13, ...numericStyle('semibold') }}>{height}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={`Station ${index + 1}, lower`} disabled={locked} onPress={() => game.nudge(index, -1)} style={{ height: 32, justifyContent: 'center' }}>
                  <Text style={{ color: locked ? c.fgFaint : c.fg, fontFamily: fonts.uiSemibold, fontSize: 18 }}>−</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}
      {game.done ? (
        <View style={{ gap: 10 }}>
          <Text style={{ color: c.fg, fontFamily: fonts.uiMedium, fontSize: 15 }}>{formatStanding(field)}</Text>
          <Bars buckets={field.buckets} yours={field.yours} />
          <View ref={shot} collapsable={false}>
            <PeakPostcard number={puzzleNumber(game.today)} reads={Math.max(1, reads)} streak={game.streak} width={width || 320} />
          </View>
          <ShareBar message={message} again="Sketch again" onAgain={game.replay} onShare={share} />
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Take a reading" onPress={game.commit} style={{ alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: SAGE, minHeight: 48 }}>
          <Text style={{ color: '#141614', fontFamily: fonts.uiSemibold, fontSize: 15 }}>Take a reading</Text>
        </Pressable>
      )}
      {game.done ? null : (
        <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 12 }}>Heights {MIN_ELEV}–{MAX_ELEV}, above the col.</Text>
      )}
    </ScrollView>
  );
}
