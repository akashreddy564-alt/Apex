import { useRouter } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { GoatSays } from '@/components/brand/GoatSays';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition, useReducedMotion } from 'react-native-reanimated';

import { haptics, PressScale, riseIn } from '@/components/motion';
import { BoardFilters } from '@/components/ranking/BoardFilters';
import { PeakMark } from '@/components/ranking/PeakMark';
import { clearRankArrival, useRankArrival } from '@/components/ranking/rankArrival';
import { TopThree } from '@/components/ranking/TopThree';
import { useRankReveal } from '@/components/ranking/useRankReveal';
import { ScoreBadge } from '@/components/score/ScoreBadge';
import { useColors } from '@/hooks/useColors';
import { useSizeOf } from '@/hooks/useAlike';
import { useRankings, type BucketSection } from '@/hooks/useRankings';
import { useYourTrailStats } from '@/hooks/useYourTrailStats';
import { RatingTag } from '@/components/trail/RatingTag';
import { isFiltered, narrow, NO_WANTS, placeLine, type BoardWants } from '@/lib/boardFilter';
import { trailNumbers } from '@/lib/trailPlan';
import { formatOptionalDistance, formatOptionalElevation } from '@/lib/format';
import type { Bucket } from '@/lib/ranking';
import { lacksPlace } from '@/lib/placeLabel';
import type { UnrankedHike } from '@/lib/unrankedHikes';
import { rankReason } from '@/lib/reasons';
import { SHORT_LABELS } from '@/lib/scoreBadge';
import { withAlpha } from '@/theme/color';
import { fonts, numericStyle } from '@/theme/tokens';
import type { LeaderboardEntry, Trail } from '@/types/trail';

interface RankingsListProps {
  onOpenTrail: (trailId: string) => void;
  /** Trails in your Log that aren't ranked yet, each with a Rank button. */
  unranked?: UnrankedHike[];
  onRank?: (hike: UnrankedHike) => void;
  /** Height from the top of this list to the start slider, which the top three fit inside. */
  room?: number;
  /** Shown right under the top three (the journal preview). */
  underTop?: ReactNode;
  /** Opens already filtered to one effort, from a "#2 of 14 moderate hikes" link. */
  startLevel?: string | null;
  /** New for each such link, so a second tap works after the filter was cleared. */
  startKey?: string;
  /** Where the filters sit inside this list, when a link opened it filtered: scroll there. */
  onStart?: (y: number) => void;
}

/** Logged, not ranked: the trail, where it is, and one tap to rank it. */
function NotRankedYet({ hikes, onRank, onOpen }: { hikes: UnrankedHike[]; onRank?: (hike: UnrankedHike) => void; onOpen: (trailId: string) => void }) {
  const c = useColors();
  if (hikes.length === 0) return null;
  return (
    <View style={{ marginTop: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 4 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: c.fgMuted }} />
        <Text style={{ color: c.fgMuted, fontFamily: fonts.uiSemibold, fontSize: 12, letterSpacing: 0.9 }}>NOT RANKED YET</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: c.raised }} />
      </View>
      {hikes.map((hike, index) => (
        <View
          key={hike.trailId}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: index === 0 ? 0 : 1, borderColor: c.raised }}
        >
          <PressScale to={0.98} accessibilityRole="button" accessibilityLabel={`Open ${hike.name}`} onPress={() => onOpen(hike.trailId)} style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{hike.name}</Text>
            {!lacksPlace({ region: hike.region }) ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                <MapPin size={12} strokeWidth={1.8} color={c.fgMuted} />
                <Text numberOfLines={1} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>{hike.region}</Text>
              </View>
            ) : null}
          </PressScale>
          {onRank ? (
            <PressScale
              to={0.95}
              accessibilityRole="button"
              accessibilityLabel={`Rank ${hike.name}`}
              onPress={() => onRank(hike)}
              hitSlop={6}
              style={{ backgroundColor: c.accent, borderRadius: 999, paddingHorizontal: 16, minHeight: 36, justifyContent: 'center' }}
            >
              <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 14 }}>Rank</Text>
            </PressScale>
          ) : null}
        </View>
      ))}
    </View>
  );
}

type Filter = 'all' | Bucket;

interface Placed {
  entry: LeaderboardEntry;
  section: BucketSection;
  /** Overall place: Loved first, then Fine, then Didn't like, best first. */
  rank: number;
}

/** Place, then your distance and climb when they're known. Never a row of dashes. */
function Meta({ trail }: { trail: Trail }) {
  const c = useColors();
  const yours = useYourTrailStats(trail.id);
  const numbers = trailNumbers(trail, yours);
  const km = numbers?.distanceKm ?? null;
  const gain = numbers?.gainM ?? null;
  const parts: { text: string; color: string }[] = [];
  if (!lacksPlace(trail)) parts.push({ text: trail.region, color: c.fgMuted });
  if (km != null && km > 0) parts.push({ text: formatOptionalDistance(km), color: c.distance });
  if (gain != null && gain > 0) parts.push({ text: `↑${formatOptionalElevation(gain)}`, color: c.climb });
  const rating = numbers?.rating ?? null;
  if (parts.length === 0 && !rating) return null;
  return (
    <>
    {parts.length > 0 ? (
    <Text numberOfLines={1} style={{ fontFamily: fonts.mono, fontSize: 11, color: c.fgFaint, marginTop: 3 }}>
      {parts.map((part, i) => (
        <Text key={part.text}>
          {i > 0 ? '  ·  ' : ''}
          <Text style={{ color: part.color }}>{part.text}</Text>
        </Text>
      ))}
    </Text>
    ) : null}
    {rating ? (
      <View style={{ marginTop: 4 }}>
        <RatingTag rating={rating} />
      </View>
    ) : null}
    </>
  );
}

function RankRow({
  placed,
  reason,
  index,
  divider,
  arriving,
  onPress,
  among,
}: {
  placed: Placed;
  reason: string | null;
  index: number;
  /** A hairline above every row but the first of its bucket. */
  divider: boolean;
  arriving: boolean;
  onPress: () => void;
  /** Its place in a filtered list, and the line that says so. */
  among?: { place: number; line: string };
}) {
  const c = useColors();
  const { entry, section, rank } = placed;
  const tone = c[section.bucket];
  const { rankOn, showPeak } = useRankReveal(arriving);
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reduceMotion ? undefined : riseIn(index)}
      layout={reduceMotion ? undefined : LinearTransition.duration(220)}
    >
      <PressScale
        to={0.985}
        accessibilityRole="button"
        accessibilityLabel={among ? `${entry.trail.name}, ${among.line}` : `Number ${rank}, ${entry.trail.name}`}
        onPress={onPress}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          marginHorizontal: 16,
          paddingVertical: 14,
          borderTopWidth: divider ? 1 : 0,
          borderTopColor: c.border,
          backgroundColor: arriving ? withAlpha(tone, 0.16) : 'transparent',
          position: 'relative',
        }}
      >
        <Text
          style={{
            width: 28,
            textAlign: 'left',
            fontFamily: fonts.displayExtraBold,
            fontSize: 22,
            lineHeight: 26,
            color: tone,
            opacity: rankOn ? 1 : 0,
            fontVariant: ['tabular-nums'],
          }}
        >
          {among?.place ?? rank}
        </Text>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>
            {entry.trail.name}
          </Text>
          <Meta trail={entry.trail} />
          {among ? <Text style={{ marginTop: 4, fontFamily: fonts.ui, fontSize: 13, color: c.fgMuted }}>{among.line}</Text> : null}
          {reason && !among ? (
            <Text numberOfLines={1} style={{ marginTop: 4, fontFamily: fonts.ui, fontSize: 13, color: c.fgMuted }}>
              {reason}
            </Text>
          ) : null}
        </View>
        <ScoreBadge bucket={section.bucket} score={entry.score} size="sm" />
        {showPeak ? <PeakMark height={22} style={{ left: 0, top: 16 }} /> : null}
      </PressScale>
    </Animated.View>
  );
}

function FilterChip({ label, count, tone, on, onPress }: { label: string; count?: number; tone?: string; on: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <PressScale
      to={0.94}
      haptic={false}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={count == null ? label : `${label}, ${count}`}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 36,
        paddingHorizontal: 13,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: on ? c.fg : c.raised,
        backgroundColor: on ? c.fg : c.surface,
      }}
    >
      {tone ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: tone }} /> : null}
      <Text style={{ color: on ? c.bg : c.fg2, fontFamily: fonts.uiMedium, fontSize: 13 }}>{label}</Text>
      {count != null ? <Text style={{ color: on ? withAlpha(c.bg, 0.7) : c.fgFaint, fontSize: 12, ...numericStyle('medium') }}>{count}</Text> : null}
    </PressScale>
  );
}

/**
 * Your ranked trails: the top three, chips to show one bucket, then every other
 * trail with its place, route and score. Loved, Fine and Didn't like each keep
 * their color all the way down.
 */
export function RankingsList({ onOpenTrail, unranked = [], onRank, room = 360, underTop, startLevel = null, startKey, onStart }: RankingsListProps) {
  const c = useColors();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const arrivedId = useRankArrival();
  const { sections } = useRankings();
  const [filter, setFilter] = useState<Filter>('all');
  const [wants, setWants] = useState<BoardWants>({ ...NO_WANTS, level: startLevel });
  const link = `${startLevel ?? ''}:${startKey ?? ''}`;
  const [started, setStarted] = useState(link);
  if (started !== link) {
    setStarted(link);
    if (startLevel !== null) {
      setWants({ ...NO_WANTS, level: startLevel });
      setFilter('all');
    }
  }
  const sizeOf = useSizeOf();
  const filterY = useRef(0);
  const start = useRef(onStart);
  useEffect(() => {
    start.current = onStart;
  }, [onStart]);
  useEffect(() => {
    if (startLevel === null) return;
    // Once the filtered rows are laid out.
    const wait = setTimeout(() => start.current?.(filterY.current), 120);
    return () => clearTimeout(wait);
  }, [startLevel, startKey]);

  const placed: Placed[] = useMemo(() => {
    let rank = 0;
    const seen = new Set<string>();
    // One row per trail (a trail ranked both before and after sign-in shows once).
    return sections.flatMap((section) =>
      section.entries.filter((e) => (seen.has(e.trail.id) ? false : (seen.add(e.trail.id), true))).map((entry) => ({ entry, section, rank: ++rank })),
    );
  }, [sections]);

  // Chip counts are the rows each filter shows, so "All" is always the sum of the rest.
  const shownCount = useMemo(() => {
    const counts = new Map<Bucket, number>();
    for (const p of placed) counts.set(p.section.bucket, (counts.get(p.section.bucket) ?? 0) + 1);
    return counts;
  }, [placed]);

  // Neighbours by the overall order: "Above X, below Y".
  const reasons = useMemo(
    () => new Map(placed.map((p, i) => [p.entry.trail.id, rankReason(placed[i + 1]?.entry.trail.name ?? null, placed[i - 1]?.entry.trail.name ?? null)])),
    [placed],
  );

  useEffect(() => {
    if (!arrivedId) return;
    const row = placed.find((p) => p.entry.trail.id === arrivedId);
    const shown = row != null && !isFiltered(wants) && (row.rank <= 3 || filter === 'all' || row.section.bucket === filter);
    // A filter (or a missing row) must not leave the flag stuck for the next rank.
    if (!shown) {
      clearRankArrival(arrivedId);
      return;
    }
    const delay = reduceMotion ? 0 : 980;
    const timer = setTimeout(() => {
      haptics.tapLight();
      clearRankArrival(arrivedId);
    }, delay);
    return () => clearTimeout(timer);
  }, [arrivedId, filter, placed, reduceMotion, wants]);

  if (placed.length === 0 && unranked.length > 0) {
    return (
      <View>
        <NotRankedYet hikes={unranked} onRank={onRank} onOpen={onOpenTrail} />
        {underTop}
      </View>
    );
  }

  if (placed.length === 0) {
    return (
      <Animated.View entering={FadeIn.duration(300)} style={{ alignItems: 'center', paddingHorizontal: 32, paddingTop: 36, paddingBottom: 24 }}>
        <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 20, textAlign: 'center', marginBottom: 14 }}>Your list starts here</Text>
        <GoatSays
          align="center"
          size={92}
          lines={['Rate a hike Loved, Fine or Didn’t like, then pick between two. I’ll build your ranked list from those picks.']}
        />
        <PressScale
          to={0.96}
          accessibilityRole="button"
          accessibilityLabel="Pick a trail to rank"
          onPress={() => router.push('/trails')}
          style={{ marginTop: 18, backgroundColor: c.accent, borderRadius: 999, paddingHorizontal: 20, minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Pick a trail to rank</Text>
        </PressScale>
      </Animated.View>
    );
  }

  // The top three stay up whichever bucket is picked, so the chips never jump.
  const top = placed.slice(0, 3).map((p) => ({ trail: p.entry.trail, bucket: p.section.bucket, score: p.entry.score }));
  const some = isFiltered(wants);
  // Effort and distance place the hikes again among themselves, top three included. Scores never move.
  const alike = some ? narrow(placed.filter((p) => filter === 'all' || p.section.bucket === filter), (p) => sizeOf(p.entry.trail), wants) : [];
  const among = new Map(alike.map((a) => [a.row.entry.trail.id, { place: a.place, line: `${placeLine(a.place, a.total, wants)}, #${a.row.rank} overall` }]));
  const rows = some ? alike.map((a) => a.row) : placed.filter((p) => (filter === 'all' ? p.rank > 3 : p.section.bucket === filter));

  return (
    <View>
      <TopThree top={top} room={room} arrivedId={arrivedId} onOpenTrail={onOpenTrail} />
      {underTop}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: underTop ? 20 : 16 }} accessibilityRole="tablist">
        <FilterChip label="All" count={placed.length} on={filter === 'all'} onPress={() => setFilter('all')} />
        {sections.map((s) => (
          <FilterChip
            key={s.bucket}
            label={SHORT_LABELS[s.bucket]}
            count={shownCount.get(s.bucket) ?? 0}
            tone={c[s.bucket]}
            on={filter === s.bucket}
            onPress={() => setFilter(s.bucket)}
          />
        ))}
      </View>

      <View onLayout={(e) => (filterY.current = e.nativeEvent.layout.y)} style={{ paddingHorizontal: 16, marginTop: 6 }}>
        <BoardFilters key={started} wants={wants} onChange={setWants} />
        {some && rows.length === 0 ? (
          <Text accessibilityRole="alert" style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, paddingVertical: 12 }}>No hike you’ve ranked fits that.</Text>
        ) : null}
      </View>

      <View style={{ marginTop: 6 }}>
        {rows.map((p, index) => {
          const firstOfBucket = index === 0 || rows[index - 1]!.section.bucket !== p.section.bucket;
          return (
            <View key={p.entry.trail.id}>
              {firstOfBucket ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: index === 0 ? 4 : 14, paddingBottom: 4 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c[p.section.bucket] }} />
                  <Text style={{ color: c[p.section.bucket], fontFamily: fonts.uiSemibold, fontSize: 12, letterSpacing: 0.9 }}>
                    {SHORT_LABELS[p.section.bucket].toLocaleUpperCase('en-US')}
                  </Text>
                  <View style={{ flex: 1, height: 1, backgroundColor: withAlpha(c[p.section.bucket], 0.25) }} />
                </View>
              ) : null}
              <RankRow
                placed={p}
                reason={reasons.get(p.entry.trail.id) ?? null}
                index={index}
                divider={!firstOfBucket}
                arriving={p.entry.trail.id === arrivedId}
                onPress={() => onOpenTrail(p.entry.trail.id)}
                among={among.get(p.entry.trail.id)}
              />
            </View>
          );
        })}
      </View>
      {placed.length === 3 && !some && filter === 'all' && unranked.length === 0 ? (
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, paddingHorizontal: 16 }}>Hike number four starts your list here.</Text>
      ) : null}
      {filter === 'all' && !some ? <NotRankedYet hikes={unranked} onRank={onRank} onOpen={onOpenTrail} /> : null}
    </View>
  );
}
