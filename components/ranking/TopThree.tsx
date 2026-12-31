import { MapPin } from 'lucide-react-native';
import { useId, useMemo } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { HikePicture, hikeRoute } from '@/components/log/HikePicture';
import { PressScale } from '@/components/motion';
import { PeakMark } from '@/components/ranking/PeakMark';
import { useRankReveal } from '@/components/ranking/useRankReveal';
import { useColors } from '@/hooks/useColors';
import { lacksPlace } from '@/lib/placeLabel';
import { posterLineStyle } from '@/lib/posterFit';
import { formatRankScore, type Bucket } from '@/lib/ranking';
import { TOP_THREE_GAP, topThreeHeights } from '@/lib/topThreeFit';
import { useTrailCache } from '@/stores/trailCache';
import { fonts, numericStyle, palettes, photoPill, tabletColumn } from '@/theme/tokens';
import type { HikeLog, Trail } from '@/types/trail';

export interface TopEntry {
  trail: Trail;
  bucket: Bucket;
  score: number;
}

const MARGIN = 16;

/** The newest hike of a trail that has photos, else its newest hike. */
function pictureLog(logs: HikeLog[], trailId: string): HikeLog | null {
  const mine = logs.filter((log) => log.trail_id === trailId).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return mine.find((log) => log.photos.length > 0) ?? mine.find((log) => (log.recorded_path?.coordinates.length ?? 0) >= 2) ?? mine[0] ?? null;
}

function PlaceCard({ entry, rank, width, height, arriving, onPress }: { entry: TopEntry; rank: number; width: number; height: number; arriving: boolean; onPress: () => void }) {
  const logs = useTrailCache((s) => s.logs);
  const { rankOn, showPeak } = useRankReveal(arriving);
  const shadeId = `topShade${useId().replace(/:/g, '')}`;
  const { trail } = entry;
  const log = useMemo(() => pictureLog(logs, trail.id), [logs, trail.id]);
  const route = useMemo(() => hikeRoute(log, trail), [log, trail]);
  const first = rank === 1;
  const radius = first ? 24 : 20;
  const inset = first ? 13 : 9;
  // On a small phone the first card is short: the number shrinks so it clears the name.
  const numeral = first ? Math.min(60, Math.round((height - (height < 150 ? 73 : 92)) / 0.88)) : 38;
  const score = formatRankScore(entry.score);
  const place = lacksPlace(trail) ? null : trail.region;

  return (
    <PressScale
      to={0.97}
      accessibilityRole="button"
      accessibilityLabel={`Number ${rank}, ${trail.name}, ${score}`}
      onPress={onPress}
      style={{ width, height, borderRadius: radius }}
    >
      <View style={{ position: 'absolute', left: 0, top: 0 }}>
        <HikePicture photo={log?.photos[0] ?? null} route={route} seed={trail.id} width={width} height={height} radius={radius} />
        {/* Dark at the foot and in the number's corner in both appearances, so both read on any picture. */}
        <Svg width={width} height={height} style={{ position: 'absolute' }}>
          <Defs>
            <LinearGradient id={shadeId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.3" stopColor={photoPill.solid} stopOpacity={0} />
              <Stop offset="1" stopColor={photoPill.solid} stopOpacity={0.84} />
            </LinearGradient>
            <RadialGradient id={`${shadeId}n`} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={numeral * 2.4}>
              <Stop offset="0" stopColor={photoPill.solid} stopOpacity={0.62} />
              <Stop offset="0.45" stopColor={photoPill.solid} stopOpacity={0.34} />
              <Stop offset="1" stopColor={photoPill.solid} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={width} height={height} rx={radius} fill={`url(#${shadeId}n)`} />
          <Rect width={width} height={height} rx={radius} fill={`url(#${shadeId})`} />
        </Svg>
      </View>
      <View style={{ position: 'absolute', left: inset + 3, top: inset - 1 }}>
        <Text
          allowFontScaling={false}
          style={[{ color: '#FFFFFF', fontFamily: fonts.poster, fontSize: numeral, opacity: rankOn ? 1 : 0 }, posterLineStyle(numeral, 0, 0.92, true)]}
        >
          {rank}
        </Text>
        {showPeak ? <PeakMark height={numeral * 0.6} color="#FFFFFF" style={{ left: -2, top: numeral * 0.2 }} /> : null}
      </View>
      <View style={{ position: 'absolute', left: inset + 2, right: inset, bottom: inset, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text
            numberOfLines={height < (first ? 150 : 100) ? 1 : 2}
            maxFontSizeMultiplier={1.25}
            style={first ? { color: photoPill.text, fontFamily: fonts.display, fontSize: 21, lineHeight: 25 } : { color: photoPill.text, fontFamily: fonts.uiSemibold, fontSize: 13, lineHeight: 16 }}
          >
            {trail.name}
          </Text>
          {first && place ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 }}>
              <MapPin size={12} strokeWidth={2} color={palettes.dark.fg2} />
              <Text numberOfLines={1} maxFontSizeMultiplier={1.25} style={{ flex: 1, color: palettes.dark.fg2, fontFamily: fonts.ui, fontSize: 13 }}>
                {place}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={{ backgroundColor: photoPill.fill, borderWidth: 1, borderColor: photoPill.border, borderRadius: 999, paddingHorizontal: first ? 11 : 8, paddingVertical: first ? 4 : 2 }}>
          <Text maxFontSizeMultiplier={1.25} style={{ ...numericStyle('semibold'), color: palettes.dark[entry.bucket], fontSize: first ? 17 : 13 }}>
            {score}
          </Text>
        </View>
      </View>
    </PressScale>
  );
}

function OpenPlace({ rank, next, width, height }: { rank: number; next: boolean; width: number; height: number }) {
  const c = useColors();
  return (
    <View
      accessible
      accessibilityLabel={`Number ${rank}, still open`}
      style={{ width, height, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.border, alignItems: 'center', justifyContent: 'center', gap: 2 }}
    >
      <Text maxFontSizeMultiplier={1.25} style={{ color: c.borderStrong, fontFamily: fonts.displayExtraBold, fontSize: 22, lineHeight: 28 }}>{rank}</Text>
      <Text maxFontSizeMultiplier={1.25} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 12 }}>{next ? 'Your next favorite' : 'Open'}</Text>
    </View>
  );
}

/**
 * Your best three trails: first across the top, second and third under it,
 * each with its number in big white type on the picture. It shows from the
 * first ranked hike, with the other places open. `room` is the height left above the start slider.
 */
export function TopThree({ top, room, arrivedId, onOpenTrail }: { top: TopEntry[]; room: number; arrivedId: string | null; onOpenTrail: (trailId: string) => void }) {
  const c = useColors();
  const window = useWindowDimensions();
  const width = Math.min(window.width, tabletColumn.maxWidth) - MARGIN * 2;
  const half = (width - TOP_THREE_GAP) / 2;
  const { first, rest } = topThreeHeights(room);
  const open = 3 - top.length;
  const slot = (rank: number) => {
    const entry = top[rank - 1];
    const size = { width: rank === 1 ? width : half, height: rank === 1 ? first : rest };
    return entry ? (
      <PlaceCard key={entry.trail.id} entry={entry} rank={rank} {...size} arriving={entry.trail.id === arrivedId} onPress={() => onOpenTrail(entry.trail.id)} />
    ) : (
      <OpenPlace key={rank} rank={rank} next={rank === top.length + 1} {...size} />
    );
  };
  return (
    <View style={{ paddingHorizontal: MARGIN }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 14, marginBottom: 10 }}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.25} style={{ color: c.fg, fontFamily: fonts.display, fontSize: 20, lineHeight: 25 }}>Your top three</Text>
        {open > 0 ? <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>{open === 1 ? '1 place open' : `${open} places open`}</Text> : null}
      </View>
      {slot(1)}
      <View style={{ flexDirection: 'row', gap: TOP_THREE_GAP, marginTop: TOP_THREE_GAP }}>
        {slot(2)}
        {slot(3)}
      </View>
    </View>
  );
}
