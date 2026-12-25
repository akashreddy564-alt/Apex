import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { ContourLoader, Skeleton } from '@/components/motion';
import { SearchChip } from '@/components/search/SearchChip';
import { Note } from '@/components/search/SectionTitle';
import { useColors } from '@/hooks/useColors';
import { useNearbyTrails } from '@/hooks/useNearbyTrails';
import { useOpenTrail } from '@/hooks/useOpenTrail';
import { useYourStatsByTrail } from '@/hooks/useYourTrailStats';
import { formatOptionalDistance } from '@/lib/format';
import type { NearbyCard } from '@/lib/homeNearby';
import { say } from '@/lib/say';
import { mapCoverUrl } from '@/lib/trailCover';
import { awayLabel } from '@/lib/trailSearchRules';
import type { YourTrailStats } from '@/lib/yourTrailStats';
import { RatingTag } from '@/components/trail/RatingTag';
import { SaveButton } from '@/components/trail/SaveButton';
import { trailNumbers } from '@/lib/trailPlan';
import { withAlpha } from '@/theme/color';
import { fonts } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

const CARD_W = 168;
const MAP_H = 112;
const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
/** Two lines of name and one of place. Every card keeps the room, so the row is one height. */
const NAME_LINE = 17;
const PLACE_LINE = 14;
const WORDS_PAD = 8;
const placeText = { fontFamily: fonts.ui, fontSize: 11, lineHeight: PLACE_LINE };
/** Larger than this, "14 mi away" alone would be wider than the card. */
const PLACE_MAX_SCALE = 2;
const wordsHeight = (fontScale: number) => WORDS_PAD * 2 + 1 + (NAME_LINE * 2 + PLACE_LINE) * fontScale;
const LOST = 'Couldn’t find your location. Try again.';
const NOT_OPENED = 'Couldn’t open this trail. Try again.';

/** A label-free satellite shot of the trail with its line drawn on (Mapbox static). */
function satellite(trail: Trail): string | null {
  if (!trail.path || (trail.path.coordinates?.length ?? 0) < 2) return null;
  return mapCoverUrl(trail.path, MAPBOX_TOKEN, { width: CARD_W, height: MAP_H }, 16);
}

/** The trail's line scaled into a small box, as SVG path data. */
function miniRoute(trail: Trail, width: number, height: number, pad = 10): string | null {
  const pts = trail.path?.coordinates ?? [];
  if (pts.length < 2) return null;
  const lons = pts.map((p) => p[0]);
  const lats = pts.map((p) => p[1]);
  const minX = Math.min(...lons);
  const maxY = Math.max(...lats);
  const kx = Math.cos((lats[0] * Math.PI) / 180);
  const spanX = (Math.max(...lons) - minX) * kx || 1e-9;
  const spanY = maxY - Math.min(...lats) || 1e-9;
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const offX = (width - spanX * scale) / 2;
  const offY = (height - spanY * scale) / 2;
  return pts
    .map((p, i) => `${i ? 'L' : 'M'}${(offX + (p[0] - minX) * kx * scale).toFixed(1)} ${(offY + (maxY - p[1]) * scale).toFixed(1)}`)
    .join(' ');
}

/** The trail from above with its line on it; just the line until that loads, or without a map key. */
const MapPicture = memo(function MapPicture({ trail }: { trail: Trail }) {
  const c = useColors();
  const uri = useMemo(() => satellite(trail), [trail]);
  const route = useMemo(() => miniRoute(trail, CARD_W, MAP_H), [trail]);
  return (
    <View style={{ height: MAP_H, backgroundColor: withAlpha(c.climb, 0.12) }}>
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: CARD_W, height: MAP_H }}
          contentFit="cover"
          transition={200}
          cachePolicy="disk"
          accessibilityIgnoresInvertColors
        />
      ) : route ? (
        <Svg width={CARD_W} height={MAP_H}>
          <Path d={route} stroke={c.climb} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        </Svg>
      ) : null}
    </View>
  );
});

interface TrailCardProps {
  card: NearbyCard;
  /** The hiker's own numbers for this trail. */
  yours?: YourTrailStats;
  opening: boolean;
  failed: boolean;
  onOpen: (id: string) => void;
}

/** The rating on the map, then name, town and distance away; once hiked, the length instead, from the same source as the rating. */
function TrailCard({ card: { trail, awayM }, yours, opening, failed, onOpen }: TrailCardProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const numbers = trailNumbers(trail, yours);
  const hiked = yours && numbers?.distanceKm != null ? formatOptionalDistance(numbers.distanceKm) : null;
  const away = hiked ? null : awayLabel(awayM);
  // With nothing after it, the town keeps its state.
  const place = hiked || away ? trail.region.split(',')[0] : trail.region;
  const rating = numbers?.rating ?? null;
  const label = [trail.name, trail.region, rating?.label.toLowerCase(), hiked && (numbers?.own ? `you hiked ${hiked}` : `${hiked}, you’ve hiked it`), away].filter(Boolean).join(', ');
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ busy: opening }}
        onPress={() => onOpen(trail.id)}
        style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.8 : 1 })}
      >
        <View style={{ flex: 1, width: CARD_W, borderRadius: 16, borderWidth: 1, borderColor: withAlpha(c.climb, 0.25), backgroundColor: c.surface, overflow: 'hidden' }}>
          <MapPicture trail={trail} />
          {rating ? (
            <View pointerEvents="none" style={{ position: 'absolute', top: MAP_H - 30, left: 6, maxWidth: CARD_W - 12 }}>
              <RatingTag rating={rating} onPhoto small />
            </View>
          ) : null}
          <View style={{ minHeight: wordsHeight(fontScale), paddingHorizontal: 10, paddingVertical: WORDS_PAD }}>
            <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 13, lineHeight: NAME_LINE }} numberOfLines={failed ? 1 : 2}>
              {trail.name}
            </Text>
            {failed ? (
              <Text style={{ ...placeText, color: c.disliked, marginTop: 1 }} numberOfLines={2}>
                {NOT_OPENED}
              </Text>
            ) : (
              // One line: a long town is cut short, the distance never is.
              <View style={{ flexDirection: 'row', marginTop: 1 }}>
                {place ? (
                  <Text style={{ ...placeText, flexShrink: 1, color: c.fgMuted }} numberOfLines={1} maxFontSizeMultiplier={PLACE_MAX_SCALE}>
                    {place}
                  </Text>
                ) : null}
                {hiked || away ? (
                  <Text style={{ ...placeText, flexShrink: 0, color: c.fgMuted }} numberOfLines={1} maxFontSizeMultiplier={PLACE_MAX_SCALE}>
                    {/* A no-break space: the web drops an ordinary one at the start of a text. */}
                    {place ? '\u00a0· ' : ''}
                    {hiked ? <Text style={{ color: c.distance }}>{hiked}</Text> : away}
                  </Text>
                ) : null}
              </View>
            )}
          </View>
        </View>
      </Pressable>
      {/* Beside the card's own button, not inside it: two things to press. */}
      <View style={{ position: 'absolute', top: 2, right: 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <View pointerEvents="none" style={{ position: 'absolute', width: 34, height: 34, borderRadius: 17, backgroundColor: c.surface }} />
        {opening ? <ContourLoader size="sm" color={c.fgMuted} /> : <SaveButton trailId={trail.id} name={trail.name} region={trail.region} size={18} />}
      </View>
    </View>
  );
}

/**
 * A swipeable row of small trail cards. With location: close trails and ones
 * worth the drive, taking turns. Without it: "Popular on Apex", the bundled
 * trails, and a "Near me" button, the only thing here that asks for location.
 */
export function NearbyTrails() {
  const c = useColors();
  const yours = useYourStatsByTrail();
  const opener = useOpenTrail();
  const { picks, anywhere, finding, loading, lost, findMe } = useNearbyTrails();
  const { fontScale } = useWindowDimensions();

  const [tapped, setTapped] = useState(false);
  const notFound = tapped && lost;
  useEffect(() => {
    if (notFound) say(LOST);
  }, [notFound]);
  useEffect(() => {
    if (opener.failed) say(NOT_OPENED);
  }, [opener.failed]);
  // Off Home, a tap is over: nothing is announced, and no trail opens, over another tab.
  const { cancel } = opener;
  useFocusEffect(
    useCallback(
      () => () => {
        setTapped(false);
        cancel();
      },
      [cancel],
    ),
  );

  // Other trails start from the first card.
  const row = useRef<ScrollView>(null);
  const ids = picks?.cards.map(({ trail }) => trail.id).join() ?? '';
  useEffect(() => {
    row.current?.scrollTo?.({ x: 0, animated: false });
  }, [ids]);

  return (
    <View style={{ marginTop: 8 }}>
      {/* As tall with the button as without it, so nothing below moves. */}
      <View style={{ minHeight: 44, marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.climb }} />
        <Text style={{ flex: 1, color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }} accessibilityRole="header">
          {picks?.title ?? (finding || loading ? 'Trails near you' : ' ')}
        </Text>
        {anywhere ? (
          <SearchChip
            label="Near me"
            pin
            busy={loading || (tapped && finding)}
            onPress={() => {
              setTapped(true);
              void findMe();
            }}
          />
        ) : null}
      </View>
      {notFound ? (
        <View style={{ marginHorizontal: 16, marginTop: -10, paddingBottom: 8 }}>
          <Note>{LOST}</Note>
        </View>
      ) : null}
      {picks ? (
        <ScrollView
          ref={row}
          horizontal
          scrollsToTop={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}
        >
          {picks.cards.map((card) => (
            <TrailCard
              key={card.trail.id}
              card={card}
              yours={yours.get(card.trail.id)}
              opening={opener.opening === card.trail.id}
              failed={opener.failed === card.trail.id}
              onOpen={opener.open}
            />
          ))}
        </ScrollView>
      ) : (
        // Usually a moment, so nothing flashes by.
        <Animated.View entering={FadeIn.delay(150)} style={{ paddingLeft: 16 }}>
          <Skeleton shape="tiles" tile={{ width: CARD_W, height: MAP_H + wordsHeight(fontScale) + 2 }} />
        </Animated.View>
      )}
    </View>
  );
}
