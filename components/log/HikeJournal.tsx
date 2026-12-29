import { useMemo, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';

import { GoatSays } from '@/components/brand/GoatSays';
import { HikePicture, hikeRoute } from '@/components/log/HikePicture';
import { SwipeToDelete } from '@/components/log/SwipeToDelete';
import { TrailPatch } from '@/components/log/TrailPatch';
import { PressScale } from '@/components/motion';
import { ScoreBadge } from '@/components/score/ScoreBadge';
import { useColors } from '@/hooks/useColors';
import { formatDistance, formatDuration, formatElevation, toFeet, toMiles } from '@/lib/format';
import { journalYears, lifetimeTotals } from '@/lib/hikeJournal';
import { uniqueByTrail } from '@/lib/homeDashboard';
import { lacksPlace } from '@/lib/placeLabel';
import { DEFAULT_HIKE_TYPE, overallByScore, type Bucket } from '@/lib/ranking';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';
import { cardStyle, fonts, tabletColumn } from '@/theme/tokens';
import type { HikeLog, Trail } from '@/types/trail';

/** Hikes listed at a time: each has a picture, so a long log isn't loaded all at once. */
const PAGE = 8;
const MARGIN = 16;
const PAD = 14;
const PATCH = 64;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

interface Standing {
  rank: number;
  bucket: Bucket;
  score: number;
}

/** Each ranked trail's place in the whole list, numbered the way Rankings numbers it. */
function useStandings(trails: Map<string, Trail>): Map<string, Standing> {
  const rankings = useRankingStore((s) => s.rankings);
  return useMemo(() => {
    const rows = uniqueByTrail(overallByScore(rankings.filter((r) => r.hike_type === DEFAULT_HIKE_TYPE && trails.has(r.trail_id))));
    return new Map(rows.map((r, i) => [r.trail_id, { rank: i + 1, bucket: r.bucket, score: r.score }]));
  }, [rankings, trails]);
}

const group = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');

/** Everything so far. Miles and climb wait until a hike has logged some. */
function Totals({ logs }: { logs: HikeLog[] }) {
  const c = useColors();
  const totals = useMemo(() => lifetimeTotals(logs), [logs]);
  const miles = toMiles(totals.distanceKm);
  const stats = [
    { value: String(totals.hikes), label: totals.hikes === 1 ? 'hike' : 'hikes', color: c.fg },
    ...(miles > 0 ? [{ value: miles >= 1000 ? group(miles) : miles.toFixed(1), label: 'miles', color: c.distance }] : []),
    ...(totals.gainM > 0 ? [{ value: group(toFeet(totals.gainM)), label: 'ft climbed', color: c.climb }] : []),
  ];
  return (
    <View style={{ flexDirection: 'row', marginTop: 16 }}>
      {stats.map((stat, i) => (
        <View
          key={stat.label}
          accessible
          accessibilityLabel={`${stat.value} ${stat.label}`}
          style={{ flexGrow: 1, borderLeftWidth: i === 0 ? 0 : 1, borderLeftColor: c.border, paddingLeft: i === 0 ? 0 : 16, paddingRight: 12 }}
        >
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ color: stat.color, fontFamily: fonts.displayExtraBold, fontSize: 26, lineHeight: 32 }}>
            {stat.value}
          </Text>
          <Text maxFontSizeMultiplier={1.4} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 12, marginTop: 1 }}>{stat.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** The day on a small calendar tile, or a dash when it isn't known. */
function DayTile({ log }: { log: HikeLog }) {
  const c = useColors();
  const at = new Date(log.created_at);
  const known = !log.date_unknown && !Number.isNaN(at.getTime());
  return (
    <View
      accessible
      accessibilityLabel={known ? at.toDateString() : 'Date not known'}
      style={{ width: 46, minHeight: 50, borderRadius: 12, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}
    >
      {known ? (
        <>
          <Text maxFontSizeMultiplier={1.2} style={{ color: c.climb, fontFamily: fonts.mono, fontSize: 11, lineHeight: 15, letterSpacing: 0.8 }}>{MONTHS[at.getMonth()]}</Text>
          <Text maxFontSizeMultiplier={1.2} style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 20, lineHeight: 24 }}>{at.getDate()}</Text>
        </>
      ) : (
        <Text style={{ color: c.fgFaint, fontFamily: fonts.displayExtraBold, fontSize: 20 }}>–</Text>
      )}
    </View>
  );
}

function JournalCard({ log, trail, standing, width, onOpen, onRank }: { log: HikeLog; trail: Trail | null; standing: Standing | null; width: number; onOpen: () => void; onRank: () => void }) {
  const c = useColors();
  const route = useMemo(() => hikeRoute(log, trail), [log, trail]);
  const photo = log.photos[0] ?? null;
  const name = trail?.name ?? 'Trail';
  const medal = standing && standing.rank <= 3 ? standing.rank : null;
  const stats = [
    log.distance_km != null && log.distance_km > 0 ? formatDistance(log.distance_km) : null,
    log.elevation_gain_m != null && log.elevation_gain_m > 0 ? formatElevation(log.elevation_gain_m) : null,
    log.duration_seconds > 0 ? formatDuration(log.duration_seconds) : null,
  ].filter((part): part is string => part != null);
  const pictureW = width - PAD * 2 - 2;

  return (
    // A plain Pressable: the card also slides sideways to delete, and shouldn't shrink under the swipe.
    <Pressable accessibilityRole="button" accessibilityLabel={`${name} details`} onPress={onOpen}>
      <View style={{ ...cardStyle(c), padding: PAD }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <DayTile log={log} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7 }}>
              {medal ? <Text accessibilityLabel={`Number ${medal}`} style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 17, lineHeight: 20 }}>{medal}</Text> : null}
              <Text numberOfLines={2} style={{ flexShrink: 1, color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 20 }}>{name}</Text>
            </View>
            {trail && !lacksPlace(trail) ? (
              <Text numberOfLines={1} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 3 }}>{trail.region}</Text>
            ) : null}
          </View>
          {standing ? (
            <ScoreBadge bucket={standing.bucket} score={standing.score} size="sm" />
          ) : trail ? (
            <PressScale
              to={0.95}
              accessibilityRole="button"
              accessibilityLabel={`Rank ${name}`}
              onPress={onRank}
              hitSlop={6}
              style={{ backgroundColor: c.accent, borderRadius: 999, paddingHorizontal: 14, minHeight: 34, justifyContent: 'center' }}
            >
              <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 13 }}>Rank</Text>
            </PressScale>
          ) : null}
        </View>
        <View style={{ marginTop: 12 }}>
          <HikePicture photo={photo} route={route} seed={log.trail_id} width={pictureW} height={Math.round(pictureW * (photo || route.length >= 2 ? 0.54 : 0.3))} radius={14} />
          {log.photos.length > 1 ? (
            <View style={{ position: 'absolute', left: 10, top: 10, borderRadius: 999, backgroundColor: 'rgba(9,9,11,0.6)', paddingHorizontal: 9, paddingVertical: 3 }}>
              <Text style={{ color: '#F4F1EA', fontFamily: fonts.uiMedium, fontSize: 12 }}>{`${log.photos.length} photos`}</Text>
            </View>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
          <View style={{ flex: 1, gap: 4 }}>
            {stats.length > 0 ? <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 13, lineHeight: 18 }}>{stats.join(' · ')}</Text> : null}
            {log.notes ? <Text numberOfLines={3} style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 }}>{log.notes}</Text> : null}
            {log.hidden ? <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 12 }}>Hidden from feed</Text> : null}
          </View>
          <TrailPatch trail={trail} rank={medal} size={PATCH} />
        </View>
      </View>
    </Pressable>
  );
}

/**
 * The Hikes side of the Log: lifetime totals, then every hike as a card,
 * newest first under its year. Tap a card for its details, swipe it left to
 * delete it.
 */
export function HikeJournal({
  logs,
  trails,
  onOpen,
  onDelete,
  onRank,
}: {
  logs: HikeLog[];
  trails: Trail[];
  onOpen: (logId: string) => void;
  onDelete: (logId: string) => void;
  onRank: (log: HikeLog) => void;
}) {
  const c = useColors();
  const window = useWindowDimensions();
  const width = Math.min(window.width, tabletColumn.maxWidth) - MARGIN * 2;
  const [limit, setLimit] = useState(PAGE);
  const byId = useMemo(() => new Map(trails.map((t) => [t.id, t])), [trails]);
  const standings = useStandings(byId);
  const years = useMemo(() => journalYears(logs, limit), [logs, limit]);

  if (logs.length === 0) {
    return (
      <View style={{ marginTop: 18, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.borderStrong, paddingHorizontal: 20, paddingVertical: 22 }}>
        <GoatSays align="center" size={92} title="Your first hike goes here" lines={['Every hike you log gets a card and its own trail patch.']} />
      </View>
    );
  }

  const left = logs.length - limit;
  return (
    <View>
      <Totals logs={logs} />
      {years.map(({ year, count, logs: hikes }) => (
        <View key={year ?? 'undated'} style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 20 }}>
            <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.display, fontSize: 22, lineHeight: 27 }}>{year ?? 'Date not known'}</Text>
            <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>{count === 1 ? '1 hike' : `${count} hikes`}</Text>
          </View>
          {hikes.map((log) => {
            const trail = byId.get(log.trail_id) ?? null;
            return (
              <SwipeToDelete
                key={log.id}
                title="Delete this hike?"
                message={`${trail?.name ?? 'This hike'} comes off your log and your followers’ feeds. This can’t be undone.`}
                onDelete={() => onDelete(log.id)}
              >
                <JournalCard log={log} trail={trail} standing={standings.get(log.trail_id) ?? null} width={width} onOpen={() => onOpen(log.id)} onRank={() => onRank(log)} />
              </SwipeToDelete>
            );
          })}
        </View>
      ))}
      {left > 0 ? (
        <PressScale
          to={0.98}
          accessibilityRole="button"
          onPress={() => setLimit((n) => n + PAGE)}
          style={{ marginTop: 14, minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: c.raised, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ color: c.accent, fontFamily: fonts.uiSemibold, fontSize: 14 }}>{`Show ${Math.min(PAGE, left)} more`}</Text>
        </PressScale>
      ) : null}
    </View>
  );
}
