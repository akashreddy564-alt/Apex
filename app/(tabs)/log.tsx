import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import * as Location from 'expo-location';
import { MapPin } from 'lucide-react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter, useScrollToTop } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { lacksPlace } from '@/lib/placeLabel';
import {
  Modal,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StreakGrid } from '@/components/craft/StreakGrid';
import { SummitRegister } from '@/components/craft/SummitRegister';
import { Eyebrow, haptics, PressScale, SlideToStart } from '@/components/motion';
import { TopoHeader } from '@/components/motion/TopoHeader';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useColors } from '@/hooks/useColors';
import { useTourTarget } from '@/hooks/useTourTarget';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { LogHeader, type LogView } from '@/components/log/LogHeader';
import { LocationDenied } from '@/components/log/LocationDenied';
import { LocationExplainer } from '@/components/log/LocationExplainer';
import { PastBacklogSheet } from '@/components/log/PastBacklogSheet';
import { PastHikeSheet } from '@/components/log/PastHikeSheet';
import { RecordSession } from '@/components/log/RecordSession';
import { SwipeToDelete } from '@/components/log/SwipeToDelete';
import { TrailAssignSheet } from '@/components/log/TrailAssignSheet';
import { TrailPicker } from '@/components/log/TrailPicker';
import { HikeDetailsSheet } from '@/components/log/HikeDetailsSheet';
import { PairwiseModal } from '@/components/ranking/PairwiseModal';
import { RankingsList } from '@/components/ranking/RankingsList';
import { PhotoStrip } from '@/components/trail/PhotoStrip';
import { useLiveLocation } from '@/hooks/useLiveLocation';
import { useMyProfile } from '@/hooks/useProfile';
import { usePastBacklog, type RankStep } from '@/hooks/usePastBacklog';
import { useTrailComparison } from '@/hooks/useTrailComparison';
import { useActiveTrail } from '@/hooks/useActiveTrail';
import { useTrailGuide } from '@/hooks/useTrailGuide';
import { useTrailTracker } from '@/hooks/useTrailTracker';
import { catalogNear } from '@/lib/catalogRemote';
import { useFlyoverAccess } from '@/hooks/useInviteProgress';
import { shouldFly } from '@/lib/flyover/plan';
import { formatDistance, formatDuration } from '@/lib/format';
import { newId } from '@/lib/geo';
import { NO_REASONS, newestLog, registerRank, registerReasons } from '@/lib/logRegister';
import { weeklyStreak } from '@/lib/streak';
import { streakGrid } from '@/lib/streakGrid';
import { shouldRequestNotificationPermission } from '@/lib/notificationPermission';
import { recordingLinkPlan } from '@/lib/recordingLink';
import { startPlan } from '@/lib/pendingStartPlan';
import { deleteLog, holdPosts, pushLog, pushPost, pushTrail } from '@/lib/remoteSync';
import { matchTrails } from '@/lib/trailMatch';
import { countStep } from '@/lib/firstHike';
import { placeName } from '@/lib/geocodePlace';
import { buildUserTrail } from '@/lib/userTrail';
import {
  LOCK_SCREEN_NOTIFICATION_NOTE,
  notificationPermissionRequired,
} from '@/lib/notificationPermission';
import { usePendingStart } from '@/stores/pendingStart';
import { useRankingStore } from '@/stores/rankingStore';
import { unrankedHikes } from '@/lib/unrankedHikes';
import { MOCK_USER_ID, useTrailCache } from '@/stores/trailCache';
import { cardStyle, fonts, numericStyle, tabBarStyle, tabletColumn } from '@/theme/tokens';
import { withAlpha } from '@/theme/color';

const LOCATION_EXPLAINER_KEY = 'apex-location-explainer-accepted';
/** Record without choosing a trail; it is settled at Finish. */
const FREEFORM = '';
/** SlideToStart's track height, and its gap above the tab bar. */
const SLIDER_H = 62;
const SLIDER_GAP = 16;
const CONTOUR_H = 300;

function hikeClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** A batch of past hikes as one post: the most recently hiked leads, the rest ride along. */
/** Every hike gets its own post, dated or not, so your Hikes match your Log. */
function postsOf(logIds: string[]): string[] {
  const { logs } = useTrailCache.getState();
  return logIds.filter((id) => logs.some((log) => log.id === id));
}

export default function LogScreen() {
  const c = useColors();
  const scroll = useRef<ScrollView>(null);
  const logScrollY = useSharedValue(0);
  const onLogScroll = useAnimatedScrollHandler((e) => {
    logScrollY.value = e.contentOffset.y;
  });
  const sliderTarget = useTourTarget('slider');
  // A second tap on Log scrolls back to the top.
  useScrollToTop(scroll);
  const { profile: myProfile } = useMyProfile();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<{
    setOptions: (options: Record<string, unknown>) => void;
    setParams: (params: { recording?: string; past?: string }) => void;
  }>();
  const trails = useTrailCache((s) => s.trails);
  const logs = useTrailCache((s) => s.logs);
  const rankings = useRankingStore((s) => s.rankings);
  // Logged but never ranked: listed under Rankings with a Rank button.
  const unranked = useMemo(() => unrankedHikes(logs, rankings.map((r) => r.trail_id), trails), [logs, rankings, trails]);
  const { width: screenWidth } = useWindowDimensions();
  const tracker = useTrailTracker();
  const barInset = useTabBarInset();
  const location = useLiveLocation(tracker.isTracking, tracker.isPaused);
  const params = useLocalSearchParams<{ recording?: string; view?: string; past?: string }>();
  const router = useRouter();
  const [view, setView] = useState<LogView>(params.view === 'hikes' ? 'hikes' : 'rankings');

  useEffect(() => {
    if (params.view === 'rankings' || params.view === 'hikes') setView(params.view);
  }, [params.view]);
  const [explainer, setExplainer] = useState(false);
  const [locationDenied, setLocationDenied] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const comparison = useTrailComparison();
  const past = usePastBacklog();
  const [modalOpen, setModalOpen] = useState(false);
  const batchRef = useRef<{ steps: RankStep[]; index: number } | null>(null);
  const [batch, setBatch] = useState<{ steps: RankStep[]; index: number } | null>(null);
  // What posts to friends once a hike is ranked, or its steps are closed without ranking.
  const waitingPosts = useRef<string[]>([]);
  const waitToPost = useCallback((ids: string[]) => {
    waitingPosts.current = ids;
    void holdPosts(ids);
  }, []);
  const sendPosts = useCallback(() => {
    const ids = waitingPosts.current;
    waitingPosts.current = [];
    for (const id of ids) void pushPost(id);
  }, []);
  /** The hike in the after-hike steps, and whether they start with its details. */
  const [afterHike, setAfterHike] = useState<{ logId: string; details: boolean } | null>(null);
  const [detailsLogId, setDetailsLogId] = useState<string | null>(null);
  const closeRanking = useCallback(() => {
    sendPosts();
    batchRef.current = null;
    setBatch(null);
    setModalOpen(false);
  }, [sendPosts]);
  const startComparison = comparison.start;
  /** Details, Rank, Share for one hike. */
  const openAfterHike = useCallback(
    (log: { id: string; trail_id: string }, { details, post }: { details: boolean; post: boolean }) => {
      // Ranking an older hike never puts it on the feed; only a new one posts.
      if (post) waitToPost([log.id]);
      startComparison(log.trail_id, log.id);
      setAfterHike({ logId: log.id, details });
      // Never in the same instant as another sheet's dismiss: iOS can leave an invisible layer.
      setTimeout(() => setModalOpen(true), 450);
    },
    [startComparison, waitToPost],
  );
  const addTrail = useTrailCache((s) => s.addTrail);
  const [selectedTrailId, setSelectedTrailId] = useState(FREEFORM);
  // Empty until you pick one: a hike must never land on a trail you didn't choose.
  const [pastTrailId, setPastTrailId] = useState('');
  const [assignOpen, setAssignOpen] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  // Home's "Add past hikes" opens the sheet here. Never over a hike being recorded.
  useEffect(() => {
    if (params.past !== '1' || !tracker.hydrated) return;
    navigation.setParams({ past: undefined });
    if (tracker.isTracking) return;
    setPastOpen(true);
    void countStep('log_started');
  }, [navigation, params.past, tracker.hydrated, tracker.isTracking]);
  const [detailOpen, setDetailOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  /** A picked trail is still loading, so Start would record without it. */
  const [openingTrail, setOpeningTrail] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [notificationNote, setNotificationNote] = useState<string | null>(null);

  useEffect(() => {
    if (!tracker.isTracking) return;
    const id = setInterval(() => tracker.tick(), 1000);
    return () => clearInterval(id);
  }, [tracker.isTracking, tracker.tick]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerShown: false,
      tabBarStyle: tabBarStyle(c, tracker.isTracking, insets.bottom),
    });
  }, [navigation, tracker.isTracking, c, insets.bottom]);

  const activeTrail = useActiveTrail(tracker.session?.trailId ?? null, tracker.hydrated);

  const guide = useTrailGuide(tracker.session, tracker.hydrated, activeTrail);

  // The trail the location explainer starts once accepted.
  const pendingTrailId = useRef(FREEFORM);
  const acceptLocation = async () => {
    setStartError(null);
    await AsyncStorage.setItem(LOCATION_EXPLAINER_KEY, '1').catch(() => {});
    const permission = await Location.requestForegroundPermissionsAsync().catch(() => null);
    setExplainer(false);
    if (!permission) {
      setStartError('Location isn’t available on this device. You can still record time-only or log a past hike.');
      setLocationDenied(true);
      return;
    }
    if (!permission.granted) {
      setLocationDenied(true);
      return;
    }
    if (shouldRequestNotificationPermission(Platform.OS, Platform.Version, permission.granted)) {
      try {
        await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      } catch {
        // A declined or missing notification prompt does not block the hike.
      }
    }
    tracker.start(pendingTrailId.current);
  };

  /** Explainer check, then start recording on `trailId` (FREEFORM for none). */
  const beginTracking = useCallback(
    (trailId: string) => {
      setStartError(null);
      pendingTrailId.current = trailId;
      void AsyncStorage.getItem(LOCATION_EXPLAINER_KEY)
        .catch(() => null)
        .then(async (seen) => {
          if (seen !== '1') {
            setExplainer(true);
            return;
          }
          const enabled =
            typeof Location.hasServicesEnabledAsync === 'function'
              ? await Location.hasServicesEnabledAsync().catch(() => true)
              : true;
          if (enabled === false) {
            setStartError('Location services are turned off. Turn them on in Settings or record time-only.');
            setLocationDenied(true);
            return;
          }
          // Seen the explainer before: ask again if iOS still can, else offer Settings.
          let permissionFailed = false;
          let permission = await Location.getForegroundPermissionsAsync().catch(() => {
            permissionFailed = true;
            return null;
          });
          if (permission && !permission.granted && permission.canAskAgain) {
            permission = await Location.requestForegroundPermissionsAsync().catch(() => {
              permissionFailed = true;
              return null;
            });
          }
          if (permissionFailed) {
            setStartError('Location isn’t available on this device. You can still record time-only or log a past hike.');
            setLocationDenied(true);
            return;
          }
          if (permission && !permission.granted) {
            setStartError('Location permission is off. Turn it on in Settings or record time-only.');
            setLocationDenied(true);
          } else {
            tracker.start(trailId);
          }
        })
        .catch(() => {
          setStartError('Couldn’t start GPS tracking. Try recording time-only or logging a past hike.');
        });
    },
    [tracker.start],
  );

  // Trail detail's slider leaves a one-shot in-app request (never a URL param,
  // so a deep link can't start GPS recording). Taken on focus once hydrated.
  useFocusEffect(
    useCallback(() => {
      if (!tracker.hydrated) return;
      const pending = usePendingStart.getState().take();
      const plan = startPlan({
        pending,
        knownIds: new Set(trails.map((t) => t.id)),
        hydrated: tracker.hydrated,
        tracking: tracker.isTracking,
      });
      if (plan.start) {
        setSelectedTrailId(plan.start);
        beginTracking(plan.start);
      }
    }, [beginTracking, trails, tracker.hydrated, tracker.isTracking]),
  );

  useEffect(() => {
    if (!tracker.isTracking || !notificationPermissionRequired(Platform.OS, Platform.Version)) {
      setNotificationNote(null);
      return;
    }
    let cancelled = false;
    void PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
      .then((granted) => {
        if (!cancelled) setNotificationNote(granted ? null : LOCK_SCREEN_NOTIFICATION_NOTE);
      })
      .catch(() => {
        if (!cancelled) setNotificationNote(LOCK_SCREEN_NOTIFICATION_NOTE);
      });
    return () => {
      cancelled = true;
    };
  }, [tracker.isTracking]);

  const completeWith = (trailId?: string) => {
    const log = tracker.complete(trailId);
    setAssignOpen(false);
    setRecording(false);
    if (!log) return;
    haptics.success();
    openAfterHike(log, { details: true, post: true });
  };

  const finish = () => {
    setFinishOpen(false);
    if (tracker.session?.trailId) {
      completeWith();
      return;
    }
    // No trail yet: stop the clock while the hiker picks or names one.
    tracker.pause();
    setAssignOpen(true);
  };

  const points = tracker.session?.points;
  const suggestions = useMemo(() => {
    const first = points?.[0];
    if (!assignOpen || !first) return [];
    const recording = (points ?? []).map((p) => [p.longitude, p.latitude] as [number, number]);
    return matchTrails(first, recording, trails).flatMap((match) => {
      const trail = trails.find((t) => t.id === match.trailId);
      return trail ? [{ trail, startDistanceM: match.startDistanceM }] : [];
    });
  }, [assignOpen, points, trails]);

  // The big catalog lives on the server: fetch trails near where this hike
  // started so a known trail can be suggested (they join the cache, and the
  // suggestions above recompute).
  const startPoint = assignOpen ? points?.[0] : undefined;
  useEffect(() => {
    if (!startPoint) return;
    void catalogNear(startPoint.longitude, startPoint.latitude, 600);
  }, [startPoint]);

  const createRecordedTrail = async (name: string) => {
    const hike = tracker.session;
    if (!hike) return;
    const first = hike.points[0];
    const region = first ? await placeName(first.latitude, first.longitude) : null;
    const trail = buildUserTrail({
      id: newId(),
      ownerId: MOCK_USER_ID,
      name,
      region,
      points: hike.points,
      distanceM: hike.distanceM,
      gainM: hike.elevationGainM,
      durationSeconds: tracker.elapsedSeconds,
      now: new Date().toISOString(),
    });
    addTrail(trail);
    void pushTrail(trail);
    completeWith(trail.id);
  };

  useEffect(() => {
    const raw = Array.isArray(params.recording) ? params.recording[0] : params.recording;
    const plan = recordingLinkPlan({
      param: raw,
      hydrated: tracker.hydrated,
      tracking: tracker.isTracking,
    });
    if (plan.action === 'pause') tracker.pause();
    if (plan.action === 'finish') setFinishOpen(true);
    if (plan.clear) navigation.setParams({ recording: undefined });

    const sub = Linking.addEventListener('url', (event) => {
      const query = Linking.parse(event.url).queryParams?.recording;
      if (query === 'pause' || query === 'finish') {
        navigation.setParams({ recording: query });
      }
    });
    return () => sub.remove();
  }, [navigation, params.recording, tracker.hydrated, tracker.isTracking, tracker.pause]);

  const savePast = (draft: {
    trailId: string;
    newTrailName: string | null;
    newTrailPlace: string | null;
    hikedOn: Date;
    hours: number;
    minutes: number;
    notes: string;
    distanceKm: number | null;
    elevationGainM: number | null;
    terrain: string[];
    conditions: string[];
    gear: string[];
    companions: string[];
    difficulty: string | null;
    hikeType: string | null;
    photos: string[];
  }) => {
    let trailId = draft.trailId;
    if (draft.newTrailName) {
      const trail = buildUserTrail({
        id: newId(),
        ownerId: MOCK_USER_ID,
        name: draft.newTrailName,
        region: draft.newTrailPlace,
        points: [],
        distanceM: 0,
        gainM: 0,
        durationSeconds: 0,
        now: new Date().toISOString(),
      });
      addTrail(trail);
      void pushTrail(trail);
      trailId = trail.id;
    }
    // The next past hike starts with no trail picked.
    setPastTrailId('');
    const log = tracker.logPast({ ...draft, trailId });
    if (!log) return;
    haptics.success();
    setDetailOpen(false);
    setPastOpen(false);
    // This form already asked for the photos and notes.
    openAfterHike(log, { details: false, post: true });
  };

  const commitPast = () => {
    const result = past.commit({
      logPast: tracker.logPast,
      addTrail,
      pushTrail: (trail) => {
        void pushTrail(trail);
      },
      pushLog: (log) => {
        void pushLog(log);
      },
    });
    // Each hike posts on its own once ranking closes.
    const posts = postsOf(result.logIds);
    if (result.refused || result.steps.length === 0) {
      for (const id of posts) void pushPost(id);
      if (!result.refused && result.saved > 0) {
        haptics.success();
        setPastOpen(false);
      }
      return;
    }
    waitToPost(posts);
    setAfterHike(null);
    const run = { steps: result.steps, index: 0 };
    batchRef.current = run;
    setBatch(run);
    const first = result.steps[0]!;
    // Close the list before ranking opens. iOS can drop touches if two modals dismiss together.
    setPastOpen(false);
    setTimeout(() => {
      comparison.start(first.trailId, first.logId, first.bucket);
      setModalOpen(true);
    }, 450);
  };

  const advanceBatch = () => {
    const current = batchRef.current;
    if (!current) return;
    const nextIndex = current.index + 1;
    const step = current.steps[nextIndex];
    if (!step) return;
    const next = { ...current, index: nextIndex };
    batchRef.current = next;
    setBatch(next);
    comparison.start(step.trailId, step.logId, step.bucket);
  };

  // The 12-week grid, the streak, and the latest hike's register.
  const craft = useMemo(() => {
    const byId = new Map(trails.map((t) => [t.id, t]));
    const trailOf = (id: string) => byId.get(id);
    const streak = weeklyStreak(logs.map((l) => l.created_at));
    const latest = newestLog(logs);
    return {
      grid: streakGrid(logs, trailOf),
      streak,
      latest,
      trail: latest ? (byId.get(latest.trail_id) ?? null) : null,
      reasons: latest ? registerReasons(latest, logs, trailOf) : NO_REASONS,
      rank: latest ? registerRank(rankings, latest.trail_id, trailOf) : null,
    };
  }, [logs, rankings, trails]);

  const flyoverLocked = useFlyoverAccess().access === 'locked';
  const canFly = useTrailCache((st) => {
    const log = afterHike ? st.logs.find((l) => l.id === afterHike.logId) : undefined;
    return shouldFly({ coords: log?.recorded_path?.coordinates, online: true, hasToken: Boolean(process.env.EXPO_PUBLIC_MAPBOX_TOKEN) });
  });

  // The Finish sheet, the naming sheet and ranking stay mounted whichever layout
  // shows. Finishing swaps the recording layout for the idle one, and on iOS a
  // sheet that unmounts mid-dismiss leaves an invisible layer that eats every touch.
  const overlays = (
    <>
      <Modal visible={finishOpen} transparent animationType="fade" onRequestClose={() => setFinishOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.66)' }}>
          <View
            style={{
              backgroundColor: c.bg,
              borderTopWidth: 1,
              borderTopColor: c.border,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              // Clear of the home indicator and Android's navigation buttons.
              paddingBottom: insets.bottom + 20,
              gap: 16,
            }}
          >
            <Text style={{ color: c.fg, fontFamily: fonts.display, fontWeight: 'normal', fontSize: 22 }}>
              Finish this hike?
            </Text>
            <Text style={{ color: c.fg, fontSize: 16, ...numericStyle() }}>
              {formatDistance(tracker.distanceM / 1000)} · {hikeClock(tracker.elapsedSeconds)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Finish"
              onPress={finish}
              style={{ backgroundColor: c.accent, borderRadius: 12, alignItems: 'center', paddingVertical: 14 }}
            >
              <Text style={{ color: c.onAccent, fontSize: 16, fontFamily: fonts.uiSemibold, fontWeight: 'normal' }}>
                Finish
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Keep recording"
              onPress={() => setFinishOpen(false)}
              style={{ backgroundColor: c.raised, borderRadius: 12, alignItems: 'center', paddingVertical: 14 }}
            >
              <Text style={{ color: c.fg, fontSize: 16, fontFamily: fonts.uiMedium, fontWeight: 'normal' }}>
                Keep recording
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <TrailAssignSheet
        visible={assignOpen}
        suggestions={suggestions}
        trails={trails}
        onPick={(trailId) => completeWith(trailId)}
        onCreate={(name) => {
          void createRecordedTrail(name);
        }}
        onClose={() => setAssignOpen(false)}
      />
      <PairwiseModal
        visible={modalOpen}
        comparison={comparison}
        onClose={closeRanking}
        logId={afterHike?.logId ?? null}
        details={afterHike?.details}
        onRanked={batch ? undefined : sendPosts}
        // An older hike shown on the feed again posts with the rest, once it's ranked.
        onUnhide={(id) => {
          if (!waitingPosts.current.includes(id)) waitToPost([...waitingPosts.current, id]);
        }}
        onFlyover={canFly ? (logId) => setTimeout(() => router.push({ pathname: '/flyover/[logId]', params: { logId } }), 450) : undefined}
        flyoverLocked={flyoverLocked}
        batch={batch ? { index: batch.index, total: batch.steps.length, onAdvance: advanceBatch } : null}
      />
      <HikeDetailsSheet logId={detailsLogId} onClose={() => setDetailsLogId(null)} />
    </>
  );

  if (tracker.isTracking) {
    return (
      <>
        <View style={{ flex: 1, backgroundColor: c.bg }}>
        <RecordSession
          trailName={activeTrail?.name ?? 'New hike'}
          trailPath={activeTrail?.path ?? null}
          elevation={activeTrail?.elevation_profile ?? null}
          peakElevationM={activeTrail?.peak_elevation_m ?? null}
          paused={tracker.isPaused}
          movingSeconds={tracker.elapsedSeconds}
          totalSeconds={tracker.totalSeconds}
          pausedSeconds={Math.max(0, tracker.totalSeconds - tracker.elapsedSeconds)}
          distanceM={tracker.distanceM}
          gainM={tracker.elevationGainM}
          lossM={tracker.elevationLossM}
          elevationM={tracker.currentElevationM}
          savedAt={tracker.savedAt}
          points={tracker.session?.points ?? []}
          notice={location.message}
          notificationNote={notificationNote}
          finishSheetOpen={finishOpen}
          guide={guide && activeTrail ? { trailId: activeTrail.id, view: guide } : null}
          onPause={() => {
            haptics.tapLight();
            tracker.dismissRecovery();
            tracker.pause();
          }}
          onResume={() => {
            haptics.tapLight();
            tracker.dismissRecovery();
            tracker.resume();
          }}
          onFinish={() => {
            tracker.dismissRecovery();
            setFinishOpen(true);
          }}
          onDiscard={() => {
            // Started by mistake: throw it away without saving or ranking.
            const go = () => {
              setFinishOpen(false);
              usePendingStart.setState({ pending: null });
              tracker.dismissRecovery();
              tracker.discard();
              haptics.tapMedium();
            };
            if (Platform.OS === 'web') {
              if (window.confirm('Discard this hike? Nothing is saved.')) go();
              return;
            }
            Alert.alert('Discard this hike?', 'Nothing is saved, and it won’t be ranked.', [
              { text: 'Keep recording', style: 'cancel' },
              { text: 'Discard', style: 'destructive', onPress: go },
            ]);
          }}
        />
        </View>
        {overlays}
      </>
    );
  }

  const showSlider = tracker.hydrated && !recording && !explainer && !locationDenied;
  // Picking a trail first: Start waits where the slider was.
  const picking = recording && view === 'hikes' && !explainer && !locationDenied;
  const pickedName = trails.find((t) => t.id === selectedTrailId)?.name;
  // The glass tab bar floats over the screen. (Recording returns its own screen above.)
  const tabInset = barInset;
  const card = cardStyle(c);

  return (
    <>
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top + 12 }}>
      <TopoHeader seed="log" width={screenWidth} height={CONTOUR_H} scrollY={logScrollY} fixed color={withAlpha(c.climb, 0.28)} />
      <Animated.ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" onScroll={onLogScroll} scrollEventThrottle={16} contentContainerStyle={[tabletColumn, { paddingBottom: tabInset + (showSlider || picking ? SLIDER_GAP + SLIDER_H + 32 : 40) }]}>
        <LogHeader
          view={view}
          onView={setView}
          onStart={() => {
            setView('hikes');
            setRecording(true);
          }}
          onLogPast={() => {
            setRecording(false);
            setPastOpen(true);
            void countStep('log_started');
          }}
          onProfile={() => router.push('/account')}
          onGoal={() => router.push('/goal')}
        />

        {view === 'rankings' ? (
          <>
            {myProfile ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/friend/[id]', params: { id: myProfile.id } })}
                hitSlop={8}
                className="mx-4 mb-2 self-start active:opacity-60"
              >
                <Text style={{ color: c.accent, fontFamily: fonts.uiSemibold, fontSize: 14 }}>
                  See your list as followers see it
                </Text>
              </Pressable>
            ) : null}
            <RankingsList
              onOpenTrail={(id) => router.push(`/trail/${id}`)}
              unranked={unranked}
              onRank={(hike) => {
                openAfterHike({ id: hike.logId, trail_id: hike.trailId }, { details: true, post: false });
              }}
            />
          </>
        ) : (
        <View style={{ paddingHorizontal: 16 }}>

        {!tracker.isTracking && recording ? (
          <View className="mt-6 gap-2">
            <View className="flex-row items-center justify-between">
              <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 22 }}>Pick a trail</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel"
                onPress={() => setRecording(false)}
                hitSlop={8}
                style={{ minHeight: 44, justifyContent: 'center' }}
                className="active:opacity-70"
              >
                <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 14 }}>Cancel</Text>
              </Pressable>
            </View>
            <TrailPicker selectedId={selectedTrailId} onSelect={setSelectedTrailId} onOpening={setOpeningTrail} />
          </View>
        ) : (
          <>
            <View style={{ marginTop: 18 }}>
              <Eyebrow>Log history</Eyebrow>
              <View style={{ ...card, marginTop: 12, paddingVertical: logs.length === 0 ? 16 : 4 }}>
                {logs.length === 0 ? (
                  <Text style={{ fontFamily: fonts.ui, fontSize: 13, color: c.fgFaint }}>No hikes logged yet.</Text>
                ) : (
                  logs.map((log, i) => {
                    const trail = trails.find((t) => t.id === log.trail_id);
                    return (
                      <SwipeToDelete
                        key={log.id}
                        title="Delete this hike?"
                        message={`${trail?.name ?? 'This hike'} comes off your log and your followers’ feeds. This can’t be undone.`}
                        onDelete={() => void deleteLog(log.id)}
                      >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${trail?.name ?? 'Trail'} details`}
                        onPress={() => setDetailsLogId(log.id)}
                        style={{ paddingVertical: 12, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.raised, backgroundColor: c.surface }}
                      >
                        <View className="flex-row items-baseline justify-between gap-3">
                          <Text style={{ flex: 1, fontFamily: fonts.uiMedium, fontSize: 15, color: c.fg }} numberOfLines={1}>
                            {trail?.name ?? 'Trail'}
                          </Text>
                          {log.duration_seconds > 0 ? (
                            <Text style={{ ...numericStyle(), fontSize: 13, color: c.fgMuted }}>
                              {formatDuration(log.duration_seconds)}
                            </Text>
                          ) : null}
                        </View>
                        {trail && !lacksPlace(trail) ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}>
                            <MapPin size={12} strokeWidth={2} color={c.fgMuted} />
                            <Text style={{ flex: 1, fontFamily: fonts.ui, fontSize: 13, color: c.fgMuted }} numberOfLines={1}>
                              {trail.region}
                            </Text>
                          </View>
                        ) : null}
                        {log.notes ? (
                          <Text style={{ fontFamily: fonts.ui, fontSize: 13, lineHeight: 18, color: c.fgFaint, marginTop: 4 }} numberOfLines={2}>
                            {log.notes}
                          </Text>
                        ) : null}
                        {log.hidden ? (
                          <Text style={{ fontFamily: fonts.ui, fontSize: 12, color: c.fgFaint, marginTop: 4 }}>Hidden from feed</Text>
                        ) : null}
                        <PhotoStrip photos={log.photos} />
                      </Pressable>
                      </SwipeToDelete>
                    );
                  })
                )}
              </View>
            </View>
            <View style={{ marginTop: 26 }}>
              <View style={{ marginBottom: 12 }}>
                <Eyebrow>Latest · Summit register</Eyebrow>
              </View>
              <SummitRegister
                key={craft.latest?.id ?? 'empty'}
                log={craft.latest}
                trail={craft.trail}
                number={logs.length}
                reasons={craft.reasons}
                rank={craft.rank}
                onOpen={craft.trail ? () => router.push(`/trail/${craft.trail?.id}`) : undefined}
              />
            </View>
            <View style={{ marginTop: 26 }}>
              <StreakGrid grid={craft.grid} streakWeeks={craft.streak.weeks} atRisk={craft.streak.atRisk} />
            </View>
          </>
        )}
        </View>
        )}
      </Animated.ScrollView>

      {showSlider || picking ? (
        // A band in the page color behind the slider, so cards scrolling under it fade out instead of colliding with it.
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: tabInset + SLIDER_GAP + SLIDER_H + 14, backgroundColor: withAlpha(c.bg, 0.94) }}
        />
      ) : null}
      {showSlider ? (
        <View {...sliderTarget} style={{ position: 'absolute', left: 16, right: 16, bottom: tabInset + SLIDER_GAP }}>
          {startError ? (
            <View style={{ marginBottom: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.disliked }}>
              <Text style={{ color: c.disliked, fontFamily: fonts.uiMedium, fontSize: 13 }}>{startError}</Text>
            </View>
          ) : null}
          <SlideToStart
            label="Slide to start a hike"
            a11yLabel="Start a hike"
            // An in-app gesture; recording never starts from a URL.
            onComplete={() => beginTracking(FREEFORM)}
          />
        </View>
      ) : null}

      {picking ? (
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: tabInset + SLIDER_GAP }}>
          {startError ? <Text style={{ marginBottom: 8, color: c.disliked, fontFamily: fonts.uiMedium, fontSize: 13 }}>{startError}</Text> : null}
          <PressScale
            accessibilityRole="button"
            accessibilityLabel={openingTrail ? 'Opening that trail' : pickedName ? `Start tracking ${pickedName}` : 'Start tracking'}
            accessibilityState={{ disabled: openingTrail, busy: openingTrail }}
            disabled={openingTrail}
            haptic={false}
            onPress={() => {
              haptics.tapMedium();
              beginTracking(selectedTrailId);
            }}
            style={{ height: SLIDER_H, borderRadius: 20, paddingHorizontal: 18, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', opacity: openingTrail ? 0.5 : 1 }}
          >
            <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 17 }}>{openingTrail ? 'Opening that trail' : 'Start tracking'}</Text>
            {pickedName && !openingTrail ? (
              <Text numberOfLines={1} style={{ color: c.onAccent, fontFamily: fonts.uiMedium, fontSize: 13, marginTop: 1 }}>{pickedName}</Text>
            ) : null}
          </PressScale>
        </View>
      ) : null}

      <PastBacklogSheet
        visible={pastOpen}
        trails={trails}
        model={past}
        onClose={() => {
          past.discard();
          setPastOpen(false);
        }}
        onCommit={commitPast}
        onDetailed={() => {
          setPastOpen(false);
          setTimeout(() => setDetailOpen(true), 450);
        }}
      />
      <PastHikeSheet
        visible={detailOpen}
        trails={trails}
        trailId={pastTrailId}
        onTrailId={setPastTrailId}
        onClose={() => setDetailOpen(false)}
        onContinue={savePast}
      />
      {locationDenied ? (
        <View className="absolute inset-0">
          <LocationDenied
            onTimeOnly={() => {
              setLocationDenied(false);
              tracker.start(pendingTrailId.current);
            }}
            onDismiss={() => setLocationDenied(false)}
          />
        </View>
      ) : null}
      {explainer ? (
        <View className="absolute inset-0">
          <LocationExplainer
            onContinue={() => {
              void acceptLocation();
            }}
            onDismiss={() => setExplainer(false)}
          />
        </View>
      ) : null}
    </View>
    {overlays}
    </>
  );
}
