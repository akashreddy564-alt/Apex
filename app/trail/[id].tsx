import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { Lock, Play } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ElevationScrubber } from '@/components/craft/ElevationScrubber';
import { PressScale, SlideToStart } from '@/components/motion';
import { ShareHikeSheet } from '@/components/share/ShareHikeSheet';
import { MileByMile } from '@/components/trail/MileByMile';
import { TrailActions } from '@/components/trail/TrailActions';
import { TakeItWithYou } from '@/components/trail/TakeItWithYou';
import { TrailConditions } from '@/components/trail/TrailConditions';
import { TrailInfo } from '@/components/trail/TrailInfo';
import { TrailTasteLine } from '@/components/home/TastePicks';
import { TrailRankings } from '@/components/trail/TrailRankings';
import { TrailSights } from '@/components/trail/TrailSights';
import { TrailStats } from '@/components/trail/TrailStats';
import { TrailSummary } from '@/components/trail/TrailSummary';
import { SHAPE_LABEL, TrailHero, heroHeight } from '@/components/trail/TrailHero';
import { TrailMapTop } from '@/components/trail/TrailMapTop';
import { TrailPlaceField } from '@/components/trail/TrailPlaceField';
import { trailNotes } from '@/data/trailNotes';
import { useColors } from '@/hooks/useColors';
import { useFlyoverAccess } from '@/hooks/useInviteProgress';
import { useHikerStats } from '@/hooks/useHikerStats';
import { useScreenshotShare } from '@/hooks/useScreenshotShare';
import { withAlpha } from '@/theme/color';
import { useTrailOwnerLabels } from '@/hooks/useTrailOwnerLabel';
import { useYourTrailStats } from '@/hooks/useYourTrailStats';
import { useTrailTracker } from '@/hooks/useTrailTracker';
import { CATALOG_CREDIT, isCatalogTrail } from '@/lib/catalog';
import { ensureTrail } from '@/lib/catalogRemote';
import { newestLog } from '@/lib/logRegister';
import { AlikePlace } from '@/components/ranking/AlikePlace';
import { describePlacement, placementScoreLabel } from '@/lib/ranking';
import { trailCover } from '@/lib/trailCover';
import type { MapLook } from '@/lib/topoMap';
import { trailHeadline } from '@/lib/trailHeadline';
import { trailLine, walkedPerMapped } from '@/lib/trailLine';
import { isParkNetwork, planTrail, type HikeMode } from '@/lib/trailPlan';
import { useRankingStore } from '@/stores/rankingStore';
import { usePendingStart } from '@/stores/pendingStart';
import { useTrailCache } from '@/stores/trailCache';
import { cardStyle, fonts } from '@/theme/tokens';

const ENTRANCE = { damping: 20, stiffness: 240, mass: 0.85 };
const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
/** SlideToStart's track height. */
const SLIDER_H = 62;
const SLIDER_GAP = 16;

export default function TrailDetailScreen() {
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tracker = useTrailTracker();
  const { id } = useLocalSearchParams<{ id: string }>();
  const trailParam = id;
  const trail = useTrailCache((s) => s.getTrail(String(id)));
  const yours = useYourTrailStats(String(id));
  const hikers = useHikerStats(String(id)).data ?? null;
  // There and back or one way; kept per trail, so the next trail opens on its own default.
  const [picked, setPicked] = useState<{ id: string; mode: HikeMode } | null>(null);
  const mode = picked?.id === String(id) ? picked.mode : undefined;
  const headline = useMemo(
    () =>
      trail
        ? trailHeadline(
            trail,
            mode,
            hikers,
            yours ? { distanceKm: yours.distanceKm, gainM: yours.elevationGainM, seconds: yours.durationSeconds } : null,
          )
        : null,
    [trail, mode, hikers, yours],
  );
  // The big catalog lives on the server: fetch a trail this phone hasn't seen.
  const [lookup, setLookup] = useState<'loading' | 'done'>(trail ? 'done' : 'loading');
  useEffect(() => {
    if (trail) return;
    let live = true;
    setLookup('loading');
    void ensureTrail(String(id)).finally(() => {
      if (live) setLookup('done');
    });
    return () => {
      live = false;
    };
  }, [id, trail]);
  const ownerLabel = useTrailOwnerLabels();
  const recorded = useTrailCache((s) => {
    let best: (typeof s.logs)[number] | null = null;
    let bestTime = Number.NEGATIVE_INFINITY;
    for (const entry of s.logs) {
      if (entry.trail_id !== String(id) || !entry.recorded_path) continue;
      const time = Date.parse(entry.created_at);
      const stamp = Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
      if (!best || stamp >= bestTime) {
        best = entry;
        bestTime = stamp;
      }
    }
    return best?.recorded_path ?? null;
  });
  // The newest recorded hike here, for "Play flyover".
  const recordedLogId = useTrailCache((s) => {
    let id: string | null = null;
    let at = '';
    for (const entry of s.logs) {
      if (entry.trail_id !== String(trailParam) || !entry.recorded_path || entry.recorded_path.coordinates.length < 2) continue;
      if (id === null || entry.created_at >= at) {
        id = entry.id;
        at = entry.created_at;
      }
    }
    return id;
  });
  const flyoverLocked = useFlyoverAccess().access === 'locked';
  const logs = useTrailCache((s) => s.logs);
  // Your newest hike here: a screenshot of this page offers its poster.
  const myLogId = useMemo(() => newestLog(logs.filter((entry) => entry.trail_id === String(id)))?.id ?? null, [logs, id]);
  const [sharing, setSharing] = useState(false);
  const focused = useIsFocused();
  useScreenshotShare(focused && myLogId !== null && !sharing, () => setSharing(true));
  const rankings = useRankingStore((s) => s.rankings);
  const placement = describePlacement(rankings, String(id));
  const { width, height: windowHeight } = useWindowDimensions();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });

  const progress = useSharedValue(0);
  // The scrubber writes the route fraction here on the UI thread; the tracer reads it.
  const along = useSharedValue(0);

  useEffect(() => {
    progress.value = 0;
    progress.value = withSpring(1, ENTRANCE);
  }, [id, progress]);

  const entranceStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 16 }],
  }));

  if (!trail || !headline) {
    return (
      <View className="flex-1 items-center justify-center bg-bg">
        <Text className="font-ui text-caption text-fg-faint">{lookup === 'loading' ? 'Loading trail' : 'Trail not found'}</Text>
      </View>
    );
  }

  const notes = trailNotes(trail.id);
  const coverPath = recorded ?? trail.path;
  const cover = trailCover(
    trail.id,
    coverPath,
    logs,
    MAPBOX_TOKEN,
    { width: Math.min(640, Math.round(width)), height: Math.min(640, heroHeight(windowHeight)) },
    { framed: true },
  );
  const placementLabel = placement
    ? placementScoreLabel(placement.ranking.bucket, placement.score, placement.ordinal)
    : null;
  // A little more air above the home indicator than the bare inset.
  const sliderBottom = Math.max(insets.bottom, 12) + SLIDER_GAP;
  const showSlider = tracker.hydrated && !tracker.isTracking;
  const park = isParkNetwork(trail);
  // Always the walk back too, whatever the switch says: "Start by" is about getting out before dark.
  const daySeconds = planTrail(trail)?.seconds ?? headline.seconds;
  const routeHeading = park ? 'Several paths' : headline.shape ? SHAPE_LABEL[headline.shape] : null;
  const hasRoute = (trail.path?.coordinates?.length ?? 0) >= 2;
  const openMap = (look: MapLook) => router.push({ pathname: '/trail-map/[id]', params: { id: trail.id, look } });
  // Your own photo keeps the top of the page; the map then sits right under the numbers.
  const mapOnTop = hasRoute && cover?.kind !== 'photo';
  const chips = [...(notes.flags ?? []), placementLabel ?? 'Unranked'];
  const line = trailLine(trail.path?.coordinates ?? []);
  const walked = line ? walkedPerMapped(trail.elevation_profile, line) : 1;
  // A mapped line has one known direction; a loop, a park or half a loop doesn't.
  const milesProfile = park || headline.shape === 'loop' || headline.source !== 'trail' ? [] : headline.mode !== null ? trail.elevation_profile : headline.profile;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Animated.ScrollView
        style={{ flex: 1, backgroundColor: c.bg }}
        contentContainerStyle={{
          paddingBottom: showSlider ? sliderBottom + SLIDER_H + 24 : insets.bottom + 40,
        }}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {mapOnTop ? (
          <>
            <TrailMapTop
              key={trail.id}
              path={trail.path}
              along={along}
              width={width}
              height={heroHeight(windowHeight)}
              top={Math.max(insets.top, 10) + 6}
              onOpen={openMap}
            />
            <View style={{ paddingHorizontal: 18, paddingTop: 16 }}>
              <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontWeight: 'normal', fontSize: 30, lineHeight: 34, letterSpacing: -0.6 }}>
                {trail.name}
              </Text>
              <Text style={{ marginTop: 4, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15 }}>
                {routeHeading ? `${trail.region} · ${routeHeading}` : trail.region}
              </Text>
              <View style={{ marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {chips.map((chip) => (
                  <View key={chip} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, borderWidth: 1, borderColor: c.border }}>
                    <Text style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 12 }}>{chip}</Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : (
          <TrailHero
            trailId={trail.id}
            name={trail.name}
            region={trail.region}
            shape={trail.shape}
            flags={notes.flags}
            cover={cover}
            placementLabel={placementLabel}
            top={placement?.ordinal === 1 && placement.ranking.bucket === 'loved'}
            scrollY={scrollY}
          />
        )}

        <Animated.View style={[entranceStyle, { gap: 12, paddingHorizontal: 16, paddingTop: 14 }]}>
          <TrailActions key={`actions-${trail.id}`} trail={trail} />
          <TrailSummary trail={trail} headline={headline} onMode={(next) => setPicked({ id: trail.id, mode: next })} />
          <TrailPlaceField key={trail.id} trail={trail} />
          {hasRoute && !mapOnTop ? (
            <View style={{ borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: c.border }}>
              <TrailMapTop key={trail.id} path={trail.path} along={along} width={width - 32} height={260} onOpen={openMap} />
            </View>
          ) : null}
          {notes.route ? (
            <Text style={{ paddingHorizontal: 2, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: c.fg2 }}>{notes.route}</Text>
          ) : null}

          <TrailConditions trailId={trail.id} />
          <TrailInfo trail={trail} seconds={daySeconds} showTypical={headline.source !== 'hikers'} />

          <ElevationScrubber
            key={`${trail.id}-${headline.mode ?? 'whole'}`}
            profile={headline.profile}
            shape={headline.shape}
            progress={along}
          />
          <MileByMile profile={milesProfile} fromLowEnd={headline.mode !== null} />
          <TrailSights scale={walked} trailId={trail.id} enabled={isCatalogTrail(trail) && !park} loop={headline.shape === 'loop'} fromLowEnd={headline.mode !== null} />

          <TakeItWithYou trail={trail} distanceKm={headline.distanceKm} gainM={headline.gainM} seconds={headline.seconds} />
          {isCatalogTrail(trail) ? (
            <Text style={{ marginTop: -4, color: c.fgFaint, fontFamily: fonts.ui, fontSize: 11 }}>{CATALOG_CREDIT}</Text>
          ) : null}
          {ownerLabel(trail) ? (
            <Text style={{ marginTop: -4, color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 13 }}>{ownerLabel(trail)}</Text>
          ) : null}

          {yours ? (
            <View style={{ marginTop: 10 }}>
              <Text style={{ marginBottom: 6, color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>
                {yours.hikes > 1 ? `YOUR LAST HIKE · HIKED ${yours.hikes} TIMES` : 'YOUR HIKE'}
              </Text>
              <TrailStats
                trailId={trail.id}
                // Your hike's own rating, unless it already leads the page.
                showDifficulty={headline.source !== 'yours'}
                telemetry={{
                  peak_elevation_m: trail.peak_elevation_m,
                  elevation_gain_m: yours.elevationGainM,
                  distance_km: yours.distanceKm,
                  avg_moving_time_seconds: yours.durationSeconds,
                }}
              />
            </View>
          ) : null}

          {recordedLogId ? (
            <PressScale
              accessibilityRole="button"
              accessibilityLabel={flyoverLocked ? 'Unlock flyovers. Invite a friend to see your last hike here in 3D' : 'Play the flyover of your last hike here'}
              onPress={() => router.push({ pathname: '/flyover/[logId]', params: { logId: recordedLogId } })}
              style={{
                ...cardStyle(c),
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingVertical: 14,
              }}
            >
              {flyoverLocked ? <Lock size={18} color={c.fg} strokeWidth={1.8} /> : <Play size={18} color={c.fg} strokeWidth={1.8} fill={c.fg} />}
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>{flyoverLocked ? 'Unlock flyovers' : 'Play flyover'}</Text>
                <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>
                  {flyoverLocked ? 'Invite a friend to see your last hike here in 3D' : 'Your last hike here in 3D, with a video to share'}
                </Text>
              </View>
            </PressScale>
          ) : null}

          <TrailTasteLine trailId={trail.id} />
          <TrailRankings trailId={trail.id} />
          {placement ? <AlikePlace trailId={trail.id} /> : null}

          {placement ? null : (
            <Text style={{ marginTop: 10, color: c.fgFaint, fontFamily: fonts.ui, fontSize: 13 }}>
              Log this trail to place it in your rankings.
            </Text>
          )}
        </Animated.View>
      </Animated.ScrollView>

      {showSlider ? (
        // A band in the page color behind the slider: text scrolling under it fades instead of colliding.
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: sliderBottom + SLIDER_H + 14, backgroundColor: withAlpha(c.bg, 0.94) }}
        />
      ) : null}
      {showSlider ? (
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: sliderBottom }}>
          <SlideToStart
            label="Slide to start this hike"
            a11yLabel="Start this hike"
            onComplete={() => {
              usePendingStart.getState().request(trail.id);
              // Pop back to the tabs already under this screen and land on Log.
              // A push would stack a second tab navigator over Trail detail.
              router.dismissTo('/log');
            }}
          />
        </View>
      ) : null}
      <ShareHikeSheet logId={sharing ? myLogId : null} onClose={() => setSharing(false)} />
    </View>
  );
}
