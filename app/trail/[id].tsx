import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { Play } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DifficultyCard } from '@/components/craft/DifficultyCard';
import { ElevationScrubber } from '@/components/craft/ElevationScrubber';
import { RouteTracer } from '@/components/craft/RouteTracer';
import { Eyebrow, PressScale, SlideToStart } from '@/components/motion';
import { ShareHikeSheet } from '@/components/share/ShareHikeSheet';
import { TrailConditions } from '@/components/trail/TrailConditions';
import { TrailGlance } from '@/components/trail/TrailGlance';
import { TrailInfo } from '@/components/trail/TrailInfo';
import { TrailTasteLine } from '@/components/home/TastePicks';
import { TrailRankings } from '@/components/trail/TrailRankings';
import { TrailStats } from '@/components/trail/TrailStats';
import { TrailHero, heroHeight } from '@/components/trail/TrailHero';
import { TrailMap } from '@/components/trail/TrailMap';
import { TrailPlaceField } from '@/components/trail/TrailPlaceField';
import { trailNotes } from '@/data/trailNotes';
import { useColors } from '@/hooks/useColors';
import { useScreenshotShare } from '@/hooks/useScreenshotShare';
import { withAlpha } from '@/theme/color';
import { useTrailOwnerLabels } from '@/hooks/useTrailOwnerLabel';
import { useYourTrailStats } from '@/hooks/useYourTrailStats';
import { useTrailTracker } from '@/hooks/useTrailTracker';
import { CATALOG_CREDIT, isCatalogTrail } from '@/lib/catalog';
import { ensureTrail } from '@/lib/catalogRemote';
import { formatDistance } from '@/lib/format';
import { newestLog } from '@/lib/logRegister';
import { describePlacement, placementScoreLabel } from '@/lib/ranking';
import { trailCover } from '@/lib/trailCover';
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
  // Distance and climb come from your own hike, never the catalog (most catalog numbers are guesses).
  const yours = useYourTrailStats(String(id));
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

  if (!trail) {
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
  // A little more air above the home indicator than the bare inset.
  const sliderBottom = Math.max(insets.bottom, 12) + SLIDER_GAP;
  const showSlider = tracker.hydrated && !tracker.isTracking;
  const routeHeading = yours?.distanceKm != null ? `${formatDistance(yours.distanceKm)} on your last hike` : 'Not hiked yet';
  const hasRoute = (trail.path?.coordinates?.length ?? 0) >= 2;
  const card = cardStyle(c);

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
        <TrailHero
          trailId={trail.id}
          name={trail.name}
          region={trail.region}
          shape={trail.shape}
          flags={notes.flags}
          cover={cover}
          placementLabel={
            placement
              ? placementScoreLabel(
                  placement.ranking.bucket,
                  placement.count,
                  placement.score,
                  placement.ordinal,
                )
              : null
          }
          top={placement?.ordinal === 1 && placement.ranking.bucket === 'loved'}
          scrollY={scrollY}
          route={{ path: coverPath, along }}
        />

        <Animated.View style={[entranceStyle, { gap: 12, paddingHorizontal: 16, paddingTop: 14 }]}>
          <TrailGlance trailId={trail.id} yours={yours} />
          <TrailPlaceField key={trail.id} trail={trail} />
          <ElevationScrubber profile={trail.elevation_profile} shape={trail.shape} progress={along} />

          {hasRoute || routeHeading || notes.route ? (
            <View style={[card, { flexDirection: 'row', alignItems: 'center', gap: 14 }]}>
              {hasRoute ? <RouteTracer path={trail.path} fraction={along} /> : null}
              <View style={{ flex: 1, gap: 4 }}>
                <Eyebrow>Route</Eyebrow>
                {routeHeading ? (
                  <Text
                    style={{
                      fontFamily: fonts.display,
                      fontWeight: 'normal',
                      fontSize: 22,
                      lineHeight: 23,
                      letterSpacing: -0.33,
                      color: c.fg,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {routeHeading}
                  </Text>
                ) : null}
                {notes.route ? (
                  <Text style={{ marginTop: 2, fontFamily: fonts.ui, fontSize: 13, lineHeight: 18, color: c.fgMuted }}>
                    {notes.route}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : null}

          <TrailMap canonical={trail.path} recorded={recorded} />

          {recordedLogId ? (
            <PressScale
              accessibilityRole="button"
              accessibilityLabel="Play the flyover of your last hike here"
              onPress={() => router.push({ pathname: '/flyover/[logId]', params: { logId: recordedLogId } })}
              style={{
                ...cardStyle(c),
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingVertical: 14,
              }}
            >
              <Play size={18} color={c.fg} strokeWidth={1.8} fill={c.fg} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Play flyover</Text>
                <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>
                  Your last hike here in 3D, with a video to share
                </Text>
              </View>
            </PressScale>
          ) : null}

          {isCatalogTrail(trail) ? (
            <Text style={{ marginTop: -4, color: c.fgFaint, fontFamily: fonts.ui, fontSize: 11 }}>
              {CATALOG_CREDIT}
            </Text>
          ) : null}
          {ownerLabel(trail) ? (
            <Text style={{ marginTop: -4, color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 13 }}>
              {ownerLabel(trail)}
            </Text>
          ) : null}

          {yours?.distanceKm != null && yours.elevationGainM != null ? (
            <DifficultyCard trail={{ ...trail, distance_km: yours.distanceKm, elevation_gain_m: yours.elevationGainM }} />
          ) : null}

          <View style={{ marginTop: 10 }}>
            {yours ? (
              <>
                <Text style={{ marginBottom: 6, color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>
                  {yours.hikes > 1 ? `YOUR LAST HIKE · HIKED ${yours.hikes} TIMES` : 'YOUR HIKE'}
                </Text>
                <TrailStats
                  trailId={trail.id}
                  showDifficulty={false}
                  telemetry={{
                    peak_elevation_m: trail.peak_elevation_m,
                    elevation_gain_m: yours.elevationGainM,
                    distance_km: yours.distanceKm,
                    avg_moving_time_seconds: yours.durationSeconds,
                  }}
                />
              </>
            ) : (
              <View style={[card, { gap: 4 }]}>
                <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>Not hiked yet</Text>
                <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 }}>
                  Record or log this trail to see your distance, climb and time here.
                </Text>
              </View>
            )}
          </View>

          <TrailInfo trail={trail} />

          <TrailTasteLine trailId={trail.id} />
          <TrailRankings trailId={trail.id} />
          <TrailConditions trailId={trail.id} />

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
