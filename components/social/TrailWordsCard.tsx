import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ChevronRight, Flame } from 'lucide-react-native';
import { useMemo } from 'react';
import { Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { PressScale } from '@/components/motion';
import { HERO_PHOTOS } from '@/data/heroPhotos';
import { HERO_PLACES } from '@/data/heroPlaces';
import { useColors } from '@/hooks/useColors';
import { useDailyGame } from '@/hooks/useDaily';
import { puzzleNumber } from '@/lib/daily/date';
import { hashDate } from '@/lib/daily/random';
import { buildPuzzle, formatTime } from '@/lib/trailwords/puzzle';
import { fonts, numericStyle } from '@/theme/tokens';

const CREAM = '#F4F1EA';
const INK = '#151816';

/** Today's backdrop: one of the opening-screen places, a different one each day. */
function placeFor(date: string) {
  const places = HERO_PLACES.filter((p) => HERO_PHOTOS[p.id]);
  return places[hashDate(`trailwords-photo:${date}`) % places.length]!;
}

/**
 * Home's daily game: a wide photo banner (a new mountain every day) with the
 * puzzle number, one dot per hidden word, and Play.
 */
export function TrailWordsCard() {
  const c = useColors();
  const router = useRouter();
  const game = useDailyGame('trailwords');
  const puzzle = useMemo(() => buildPuzzle(game.today), [game.today]);
  const place = useMemo(() => placeFor(game.today), [game.today]);
  const total = puzzle.words.length;
  const solved = game.best != null;
  const draft = game.draft as { found?: unknown } | null;
  const found = solved ? total : Array.isArray(draft?.found) ? Math.min(total, draft.found.length) : 0;
  const n = puzzleNumber(game.today);
  const line = solved
    ? `Solved in ${formatTime(game.best!)}. New grid tomorrow`
    : found > 0
      ? `${found} of ${total} found`
      : `Find ${total} hidden trail words`;
  const cta = solved ? 'See grid' : found > 0 ? 'Keep going' : 'Play';

  return (
    <PressScale
      to={0.985}
      accessibilityRole="button"
      accessibilityLabel={`Play Trail Words number ${n}. ${line}. ${game.streak} day streak.`}
      onPress={() => router.push('/trailwords')}
      style={{ marginHorizontal: 16, marginTop: 12, height: 168, borderRadius: 20, overflow: 'hidden', backgroundColor: c.raised }}
    >
      <Image source={HERO_PHOTOS[place.id]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={300} accessible={false} />
      {/* A smooth dark wash, darker top and bottom, so the type reads on any photo. */}
      <Svg style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="tw-wash" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#080A09" stopOpacity={0.5} />
            <Stop offset="0.35" stopColor="#080A09" stopOpacity={0.18} />
            <Stop offset="1" stopColor="#080A09" stopOpacity={0.72} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#tw-wash)" />
      </Svg>
      <View style={{ flex: 1, padding: 16, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: CREAM, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.4 }}>
            DAILY GAME · {place.name.toUpperCase()}
          </Text>
          {game.streak > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: 'rgba(0,0,0,0.38)' }}>
              <Flame size={12} color="#F2A65A" fill="#F2A65A" strokeWidth={1.6} />
              <Text style={{ color: CREAM, fontSize: 12, ...numericStyle('semibold') }}>{game.streak}</Text>
            </View>
          ) : null}
        </View>
        <View>
          <Text numberOfLines={1} style={{ color: CREAM, fontFamily: fonts.displayExtraBold, fontSize: 22, lineHeight: 26 }}>
            Play Trail Words #{n}
          </Text>
          <Text style={{ color: 'rgba(244,241,234,0.82)', fontFamily: fonts.ui, fontSize: 13, marginTop: 3 }}>{line}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
            {/* One dot per hidden word. */}
            <View style={{ flex: 1, flexDirection: 'row', gap: 5 }}>
              {Array.from({ length: total }, (_, i) => (
                <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i < found ? '#F2A65A' : 'rgba(244,241,234,0.32)' }} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingLeft: 14, paddingRight: 10, minHeight: 34, backgroundColor: CREAM }}>
              <Text style={{ color: INK, fontFamily: fonts.uiSemibold, fontSize: 14 }}>{cta}</Text>
              <ChevronRight size={15} strokeWidth={2.2} color={INK} />
            </View>
          </View>
        </View>
      </View>
    </PressScale>
  );
}
