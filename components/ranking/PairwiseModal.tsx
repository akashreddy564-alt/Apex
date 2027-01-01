import { Image } from 'expo-image';
import { Check, Undo2 } from 'lucide-react-native';
import { scheduleOnRN } from 'react-native-worklets';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ContourLoader, haptics, PressScale } from '@/components/motion';
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { withAlpha } from '@/theme/color';
import { useColors } from '@/hooks/useColors';
import { LeaderboardReveal } from '@/components/ranking/LeaderboardReveal';
import { markRankArrival } from '@/components/ranking/rankArrival';
import { HikeTile } from '@/components/ranking/HikeTile';
import { KeepRankActions, KeepRankPlace } from '@/components/ranking/KeepRank';
import { FlowHeader, FlowIconButton, type FlowStep } from '@/components/flow/FlowHeader';
import { HikeDetailsStep, type HikeDetailsStepHandle } from '@/components/log/HikeDetailsStep';
import { HikeShareView, SHARE_BG } from '@/components/share/HikeShareView';
import { usePhotoUri } from '@/hooks/usePhotoUri';
import { lacksPlace } from '@/lib/placeLabel';
import type { UseTrailComparisonResult } from '@/hooks/useTrailComparison';
import {
  DISTANCE_UNIT,
  ELEVATION_UNIT,
  formatDuration,
  toFeet,
  toMiles,
} from '@/lib/format';
import { BUCKET_BANDS, BUCKETS, DEFAULT_HIKE_TYPE, describePlacement, type Bucket } from '@/lib/ranking';
import { currentPlace } from '@/lib/repeatHike';
import { yourTrailStats } from '@/lib/yourTrailStats';
import { resolveRoute } from '@/lib/routeSource';
import { savedDifficulty } from '@/lib/difficulty';
import { pushLog, pushRankings } from '@/lib/remoteSync';
import { maybeAskForReview } from '@/lib/reviewPrompt';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';
import { fonts, numericStyle, type Palette } from '@/theme/tokens';
import type { HikeLog, Trail } from '@/types/trail';

interface PairwiseModalProps {
  visible: boolean;
  comparison: UseTrailComparisonResult;
  onClose: () => void;
  /** The hike being ranked. With it, the poster follows the ranking. */
  logId?: string | null;
  /** Start with photos, notes and who came, before any rating. */
  details?: boolean;
  /** The ranking is saved. Runs before the poster shows, so the post never waits on it. */
  onRanked?: () => void;
  /** "Hide from feed" was turned off in Details. */
  onUnhide?: (logId: string) => void;
  /** Leaves for the 3D flyover of this hike. */
  onFlyover?: (logId: string) => void;
  /** Flyovers need an invited friend first: the share step says so. */
  flyoverLocked?: boolean;
  /** Set while a past-hike batch is being ranked. Next hike saves and continues. */
  batch?: { index: number; total: number; onAdvance: () => void } | null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function hikeWhen(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const today =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  return today ? 'today' : `${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

function latestLog(logs: HikeLog[], trailId: string, recordedOnly = false): HikeLog | null {
  let best: HikeLog | null = null;
  let bestTime = Number.NEGATIVE_INFINITY;
  for (const log of logs) {
    if (log.trail_id !== trailId) continue;
    if (recordedOnly && !log.recorded_path) continue;
    const time = Date.parse(log.created_at);
    const stamp = Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
    if (!best || stamp >= bestTime) {
      best = log;
      bestTime = stamp;
    }
  }
  return best;
}

/** Your photo of a trail: this hike's own first, else the newest one there. */
function photoOf(logs: HikeLog[], trailId: string, logId?: string | null): string | null {
  const own = logId ? logs.find((row) => row.id === logId)?.photos[0] : undefined;
  if (own) return own;
  return logs
    .filter((row) => row.trail_id === trailId && row.photos.length > 0)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0]?.photos[0] ?? null;
}

function Stat({ value, unit, tone }: { value: string; unit?: string; tone?: string }) {
  const c = useColors();
  return (
    <Text numberOfLines={1} style={{ fontSize: 14, color: tone ?? c.fg2, ...numericStyle('semibold') }}>
      {value}
      {unit ? <Text style={{ fontSize: 12, color: c.fgMuted, ...numericStyle('medium') }}> {unit}</Text> : null}
    </Text>
  );
}

/**
 * One of the two hikes, side by side so neither reads as the default: the
 * picture first, then the name and your own numbers. The whole card is the button.
 */
function HikeCard({ trail, logId, width, onPress }: { trail: Trail; logId?: string | null; width: number; onPress: () => void }) {
  const c = useColors();
  const logs = useTrailCache((state) => state.logs);
  const log = latestLog(logs, trail.id);
  const shape = resolveRoute({
    recorded: latestLog(logs, trail.id, true)?.recorded_path ?? null,
    trailPath: trail.path,
    trailElevation: trail.elevation_profile,
    osm: null,
  });
  const when = log?.date_unknown ? '' : hikeWhen(log?.created_at ?? null);
  const place = lacksPlace(trail) ? null : trail.region;
  // Your own hike's numbers, never the catalog's.
  const yours = yourTrailStats(trail.id, logs);
  const km = yours?.distanceKm ?? null;
  const gainM = yours?.elevationGainM ?? null;

  return (
    <PressScale
      to={0.97}
      haptic={false}
      accessibilityRole="button"
      accessibilityLabel={`${trail.name} was better`}
      onPress={onPress}
      style={{ width, borderRadius: 22, padding: 6, backgroundColor: c.surface, borderWidth: 1, borderColor: c.raised }}
    >
      <HikeTile photo={photoOf(logs, trail.id, logId)} shape={shape} seed={trail.id} place={place} size={width - 14} />
      <View style={{ paddingHorizontal: 8, paddingTop: 12, paddingBottom: 10, minHeight: 132 }}>
        <Text numberOfLines={2} style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontWeight: 'normal', fontSize: 19, lineHeight: 22 }}>
          {trail.name}
        </Text>
        {place || when ? (
          <Text numberOfLines={2} style={{ marginTop: 4, fontSize: 13, lineHeight: 17, color: c.fgMuted, fontFamily: fonts.ui }}>
            {[place, when].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
        {/* Only what you know: no row of dashes. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 2, marginTop: 8 }}>
          {km != null ? <Stat value={toMiles(km).toFixed(1)} unit={DISTANCE_UNIT} tone={c.distance} /> : null}
          {gainM != null ? <Stat value={String(Math.round(toFeet(gainM)))} unit={ELEVATION_UNIT} tone={c.climb} /> : null}
          {yours?.durationSeconds ? <Stat value={formatDuration(yours.durationSeconds)} /> : null}
        </View>
      </View>
    </PressScale>
  );
}

/** Your photo across the top of the rating, so you rate the day and not a name. */
function PhotoHero({ stored }: { stored: string }) {
  const c = useColors();
  const uri = usePhotoUri(stored);
  const { height } = useWindowDimensions();
  return (
    // A third of the screen at most, so all three answers fit under it.
    <Animated.View entering={FadeIn.duration(260)} style={{ height: Math.min(280, Math.round(height * 0.32)), borderRadius: 22, overflow: 'hidden', backgroundColor: c.raised, marginBottom: 20 }}>
      {uri ? <Image source={{ uri }} accessibilityLabel="Your photo of this hike" contentFit="cover" transition={150} style={{ flex: 1 }} /> : null}
    </Animated.View>
  );
}

/**
 * Everything after a hike, in one sheet: Details, Rank, Share. One Modal for
 * all of it, because iOS can drop touches when sheets close and open back to back.
 */
export function PairwiseModal({ visible, comparison, onClose, logId = null, details = false, onRanked, onUnhide, onFlyover, flyoverLocked = false, batch = null }: PairwiseModalProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const [step, setStep] = useState<FlowStep>('rank');
  // Hiked before and already ranked: keep that place, unless they ask to rank it again.
  const [again, setAgain] = useState(false);
  const [wasVisible, setWasVisible] = useState(false);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setAgain(false);
    if (visible) setStep(details && logId ? 'details' : 'rank');
  }
  const steps: FlowStep[] = [...(details && logId ? (['details'] as const) : []), 'rank', ...(logId && !batch ? (['share'] as const) : [])];
  const detailsStep = useRef<HikeDetailsStepHandle>(null);
  const rankedCount = useRef(0);
  const {
    phase,
    trailId,
    bucket,
    round,
    preview,
    progress,
    canUndo,
    pickBucket,
    choose,
    undo,
    place,
    reset,
  } = comparison;

  // Your difficulty rating, picked in Details or above the buckets and saved with the ranking.
  // `set` is false until there's something to save: then the old rating is left as it is.
  const [rating, setRating] = useState<{ value: number | null; set: boolean }>({ value: null, set: false });
  const difficulty = rating.value;
  const setDifficulty = (value: number | null) => setRating({ value, set: true });
  useEffect(() => {
    // Cleared once ranking ends too, so it can't carry over to the next hike.
    const ranked = trailId ? useRankingStore.getState().getRanking(trailId, DEFAULT_HIKE_TYPE) : undefined;
    const kept = trailId && logId && !ranked ? savedDifficulty(useTrailCache.getState().logs.find((l) => l.id === logId)?.difficulty) : null;
    setRating({ value: ranked?.difficulty ?? kept, set: kept != null });
  }, [trailId, logId]);

  /** Closed before the ranking was saved: how hard it was still counts. `syncHike` off when the hike is about to sync anyway. */
  const keepDifficulty = (syncHike = true) => {
    if (!rating.set || !trailId) return;
    const row = useRankingStore.getState().setDifficulty(trailId, difficulty);
    if (row) {
      void pushRankings([row]);
      return;
    }
    // Not ranked yet: it waits on the hike, and is there when it's ranked.
    if (!logId) return;
    useTrailCache.getState().updateLog(logId, { difficulty: difficulty == null ? null : String(difficulty) });
    const log = useTrailCache.getState().logs.find((l) => l.id === logId);
    if (log && syncHike) void pushLog(log);
  };

  const leave = () => {
    reset();
    onClose();
  };
  const discard = () => {
    keepDifficulty();
    leave();
  };

  // The loader should only flash between phases. If it lingers (no round can be built),
  // close instead of hanging: App Review treats an endless spinner as a broken app.
  const loading =
    visible && step === 'rank' && phase !== 'bucket' && !(phase === 'preview' && preview) && !round;
  const discardRef = useRef(discard);
  discardRef.current = discard;
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => discardRef.current(), LOADER_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [loading]);

  const finish = (advance: boolean) => {
    // The difficulty travels in the ranking's own save (no second request to race it).
    const arrived = trailId;
    place(rating.set ? difficulty : undefined);
    if (arrived) markRankArrival(arrived);
    const more = Boolean(batch && batch.index < batch.total - 1);
    const ranked = preview?.count ?? 0;
    reset();
    if (advance && more && batch) {
      batch.onAdvance();
      return;
    }
    onRanked?.();
    if (advance && steps.includes('share')) {
      rankedCount.current = ranked;
      setStep('share');
      return;
    }
    onClose();
    void maybeAskForReview(ranked);
  };

  const rankings = useRankingStore((s) => s.rankings);
  const allTrails = useTrailCache((s) => s.trails);
  const ranked = trailId && logId && !batch ? describePlacement(rankings, trailId) : null;
  const keptPlace = ranked && trailId ? currentPlace(rankings, trailId, (id) => allTrails.find((t) => t.id === id)?.name) : null;

  /** Same place as before: nothing about the ranking is saved again, and the hike still posts. */
  const keepRank = () => {
    keepDifficulty();
    rankedCount.current = ranked?.count ?? 0;
    reset();
    onRanked?.();
    setStep('share');
  };

  const leaveShare = () => {
    onClose();
    void maybeAskForReview(rankedCount.current);
  };

  const pick = (choice: 'challenger' | 'opponent' | 'too_close' | 'skip') => {
    haptics.select();
    choose(choice);
  };

  const trailName = useTrailCache((s) => s.trails.find((t) => t.id === trailId)?.name ?? 'this hike');
  // Leaving the result screen keeps the ranking; anywhere earlier, nothing is saved.
  const close =
    step === 'share' ? leaveShare
    : step === 'details' ? () => { keepDifficulty(false); detailsStep.current?.save(); leave(); }
    : phase === 'preview' && preview ? () => finish(false)
    : discard;
  const heroPhoto = useTrailCache((s) => (trailId ? photoOf(s.logs, trailId, logId) : null));
  const cardWidth = Math.min(260, Math.floor((screenWidth - 32 - 10) / 2));

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: step === 'share' ? SHARE_BG : c.bg, paddingTop: insets.top + 6 }}>
        {step === 'share' && logId ? (
          <HikeShareView
            logId={logId}
            headerHeight={56}
            header={
              <View style={{ height: 56, justifyContent: 'center', alignItems: 'center' }}>
                <Text accessibilityRole="header" style={{ color: '#F4F1EA', fontFamily: fonts.uiSemibold, fontSize: 17 }}>Share your hike</Text>
              </View>
            }
            onDone={leaveShare}
            onFlyover={onFlyover ? () => { onClose(); onFlyover(logId); } : undefined}
            flyoverLocked={flyoverLocked}
          />
        ) : step === 'details' && logId ? (
          <>
            <FlowHeader steps={steps} step="details" onClose={close} />
            <HikeDetailsStep ref={detailsStep} logId={logId} difficulty={difficulty} onDifficulty={setDifficulty} onNext={() => setStep('rank')} onUnhide={onUnhide} />
          </>
        ) : phase === 'preview' && preview ? (
          <View style={{ flex: 1, paddingHorizontal: 16, paddingBottom: insets.bottom + 16 }}>
            <LeaderboardReveal
              key={trailId ?? 'place'}
              entries={preview.leaderboard}
              ordinalRank={preview.ordinalRank}
              score={preview.score}
              count={preview.count}
              bucket={preview.bucket}
              trailName={trailName}
              trailId={trailId}
              onBack={undo}
              onDone={() => finish(true)}
              onDismiss={batch ? () => finish(false) : undefined}
              doneLabel={batch && batch.index < batch.total - 1 ? 'Next hike' : steps.includes('share') ? 'Next: share it' : 'Done'}
              header={
                steps.length > 1 ? (
                  <View style={{ marginHorizontal: -16, marginBottom: 14 }}>
                    <FlowHeader steps={steps} step="rank" onClose={() => finish(false)} />
                  </View>
                ) : undefined
              }
              progressLabel={batch && batch.total > 1 ? `${batch.index + 1} of ${batch.total}` : undefined}
              difficulty={difficulty}
              onDifficulty={details ? undefined : setDifficulty}
            />
          </View>
        ) : phase === 'bucket' && ranked && keptPlace && trailId && !again ? (
          <View style={{ flex: 1, paddingHorizontal: 16, paddingBottom: insets.bottom + 12 }}>
            <View style={{ marginHorizontal: -16, marginBottom: 20 }}>
              <FlowHeader steps={steps} step="rank" onClose={discard} onBack={details ? () => setStep('details') : undefined} />
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }}>
              {heroPhoto ? <PhotoHero stored={heroPhoto} /> : null}
              <KeepRankPlace place={keptPlace} trailId={trailId} trailName={trailName} bucket={ranked.ranking.bucket} />
            </ScrollView>
            <KeepRankActions place={keptPlace} onKeep={keepRank} onAgain={() => setAgain(true)} />
          </View>
        ) : phase === 'bucket' ? (
          <View style={{ flex: 1, paddingHorizontal: 16, paddingBottom: insets.bottom + 16 }}>
            <View style={{ marginHorizontal: -16, marginBottom: 20 }}>
              <FlowHeader steps={steps} step="rank" onClose={discard} onBack={again && keptPlace ? () => setAgain(false) : details && logId ? () => setStep('details') : undefined} />
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
            {heroPhoto ? <PhotoHero stored={heroPhoto} /> : null}
            <Animated.Text
              entering={FadeIn.duration(260)}
              accessibilityRole="header"
              style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontWeight: 'normal', fontSize: 30, lineHeight: 34 }}
            >
              How was {trailName}?
            </Animated.Text>
            <Text style={{ marginTop: 8, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15 }}>Pick one. You can compare it next.</Text>
            <View style={{ marginTop: 22, gap: 12 }}>
              {BUCKETS.map((item, index) => (
                <Animated.View key={item} entering={FadeInDown.delay(40 + index * 50).duration(300)}>
                  <BucketChoice bucket={item} onPick={() => pickBucket(item)} />
                </Animated.View>
              ))}
            </View>
            </ScrollView>
          </View>
        ) : round ? (
          <View style={{ flex: 1 }}>
            <FlowHeader
              steps={steps}
              step="rank"
              onClose={discard}
              right={
                <FlowIconButton label="Undo last pick" onPress={undo} disabled={!canUndo}>
                  <Undo2 size={17} strokeWidth={2} color={c.fgMuted} />
                </FlowIconButton>
              }
            />
            <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16, paddingBottom: insets.bottom + 16 }}>
              <Text
                style={{
                  marginTop: 22,
                  paddingHorizontal: 4,
                  color: c.fg,
                  fontFamily: fonts.displayExtraBold,
                  fontWeight: 'normal',
                  fontSize: 30,
                  lineHeight: 32,
                }}
              >
                Which hike was better?
              </Text>
              <View style={{ marginTop: 12, paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Progress
                  step={progress?.step ?? 1}
                  estimate={progress?.estimate ?? 1}
                  remaining={progress?.remaining ?? 1}
                  tone={bucket ? c[bucket] : c.fg}
                />
                {progress ? (
                  <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 13 }}>
                    {batch && batch.total > 1 ? `Hike ${batch.index + 1} of ${batch.total} · ` : ''}
                    {progress.remaining <= 1 ? 'Last one' : `${progress.remaining} left`}
                  </Text>
                ) : null}
              </View>
              {/* In the middle of what's left, where a thumb reaches. */}
              <View style={{ flex: 1, justifyContent: 'center', paddingBottom: 24 }}>
              <Animated.View key={round.opponent.id} entering={FadeIn.duration(220)} style={{ marginTop: 18, flexDirection: 'row', justifyContent: 'center', gap: 10 }}>
                <HikeCard trail={round.challenger} logId={logId} width={cardWidth} onPress={() => pick('challenger')} />
                <HikeCard trail={round.opponent} width={cardWidth} onPress={() => pick('opponent')} />
                {/* On the seam of the two pictures. */}
                <View pointerEvents="none" style={{ position: 'absolute', top: cardWidth / 2 - 18, left: 0, right: 0, alignItems: 'center' }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.bg, borderWidth: 1, borderColor: c.raised, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: c.fgMuted, fontFamily: fonts.uiSemibold, fontSize: 13 }}>or</Text>
                  </View>
                </View>
              </Animated.View>
              <View style={{ marginTop: 18, flexDirection: 'row', justifyContent: 'center', gap: 28 }}>
                <Pressable accessibilityRole="button" onPress={() => pick('too_close')} hitSlop={8} style={{ minHeight: 40, justifyContent: 'center' }}>
                  <Text style={{ fontSize: 14, color: c.fgMuted, fontFamily: fonts.uiMedium }}>Too close to call</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => pick('skip')} hitSlop={8} style={{ minHeight: 40, justifyContent: 'center' }}>
                  <Text style={{ fontSize: 14, color: c.fgMuted, fontFamily: fonts.uiMedium }}>Skip</Text>
                </Pressable>
              </View>
              </View>
            </ScrollView>
          </View>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ContourLoader size="screen" label="Preparing comparison" />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              onPress={discard}
              style={[actionStyle(c), { flex: 0, marginTop: 24, paddingHorizontal: 28 }]}
            >
              <Text style={{ fontSize: 14, color: c.fg2, fontFamily: fonts.uiMedium }}>Cancel</Text>
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

export const LOADER_TIMEOUT_MS = 3000;

/**
 * One rating: a calm row with a ring in its color. Tapping fills the row
 * with that color from the left, checks the ring and ticks, then moves on,
 * so the choice is felt before the next screen arrives.
 */
function BucketChoice({ bucket, onPick }: { bucket: Bucket; onPick: () => void }) {
  const c = useColors();
  const tone = c[bucket];
  const fill = useSharedValue(0);
  const [picked, setPicked] = useState(false);
  const band = BUCKET_BANDS[bucket];
  const fillStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }));
  return (
    <PressScale
      to={0.98}
      haptic={false}
      disabled={picked}
      accessibilityRole="button"
      accessibilityLabel={`${band.label}, scores ${band.lo.toFixed(0)} to ${Math.round(band.hi)}`}
      onPress={() => {
        setPicked(true);
        haptics.tapMedium();
        fill.value = withTiming(1, { duration: 260 }, (finished) => {
          if (finished) scheduleOnRN(onPick);
        });
      }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        minHeight: 72,
        paddingHorizontal: 18,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: picked ? tone : c.raised,
        backgroundColor: c.surface,
        overflow: 'hidden',
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: withAlpha(tone, 0.16), transformOrigin: 'left' }, fillStyle]}
      />
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: 13,
          borderWidth: 2.5,
          borderColor: tone,
          backgroundColor: picked ? tone : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {picked ? <Check size={15} strokeWidth={3} color={c.surface} /> : null}
      </View>
      <Text style={{ flex: 1, fontSize: 19, color: c.fg, fontFamily: fonts.uiSemibold }}>{band.label}</Text>
      <Text style={{ fontSize: 13, color: c.fgMuted, ...numericStyle('medium') }}>
        {band.lo.toFixed(0)}–{Math.round(band.hi)}
      </Text>
    </PressScale>
  );
}

/** How far through the picks you are: one segment per expected pick, filled up to this one. */
function Progress({ step, estimate, remaining, tone }: { step: number; estimate: number; remaining: number; tone: string }) {
  const c = useColors();
  const total = Math.max(1, Math.min(8, estimate));
  const label = remaining <= 1 ? `Last comparison, pick ${step}` : `Pick ${step} of about ${estimate}, ${remaining} left`;
  return (
    <View
      accessibilityLabel={label}
      style={{ flex: 1, flexDirection: 'row', gap: 4 }}
    >
      {Array.from({ length: total }, (_, i) => (
        <Segment key={i} on={i < step} tone={tone} track={c.raised} />
      ))}
    </View>
  );
}

function Segment({ on, tone, track }: { on: boolean; tone: string; track: string }) {
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: withTiming(on ? 1 : 0, { duration: 320 }) }] }));
  return (
    <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View style={[{ height: 4, borderRadius: 2, backgroundColor: tone, transformOrigin: 'left' }, fill]} />
    </View>
  );
}

const actionStyle = (c: Palette) => ({
  flex: 1,
  height: 48,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: c.raised,
  backgroundColor: c.surface,
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  gap: 6,
});
