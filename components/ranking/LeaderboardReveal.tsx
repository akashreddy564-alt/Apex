import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { CountUp, haptics, PressScale } from '@/components/motion';
import { PeakMark } from '@/components/ranking/PeakMark';
import { useColors, useResolvedAppearance } from '@/hooks/useColors';
import { DIFFICULTY_LABELS } from '@/lib/difficulty';
import { BUCKET_BANDS, formatRankScore, type Bucket } from '@/lib/ranking';
import { withAlpha } from '@/theme/color';
import { difficultyRamp, fonts, numericStyle } from '@/theme/tokens';
import type { LeaderboardEntry } from '@/types/trail';

const SPRING = { damping: 18, stiffness: 260, mass: 0.7 };
/** Scores show from the third hike in a bucket; before that a place in it means more than a number. */
const SCORE_FROM = 3;
/** The list's existing stagger. The new row lands on this clock; it is not shortened. */
const ROW_BASE_MS = 380;
const ROW_STAGGER_MS = 45;
const ROW_LAND_MS = 420;
/**
 * PeakMark starts fading 720ms after it mounts and the fade lasts 220ms.
 * The rank and the haptic wait until that fade is finished, so the numeral
 * never shares the slot with the peak.
 */
const PEAK_GONE_MS = 720 + 220;

function rowLandDelay(index: number): number {
  return Math.max(ROW_LAND_MS, ROW_BASE_MS + index * ROW_STAGGER_MS);
}

interface LeaderboardRevealProps {
  entries: LeaderboardEntry[];
  ordinalRank: number;
  score: number;
  /** Full bucket size, including rows that are not on screen. */
  count: number;
  bucket: Bucket;
  trailName: string;
  /** Back to the last pick, or to the rating when there were no picks. */
  onBack: () => void;
  onDone: () => void;
  /** Your difficulty rating (1–5), optional; saved with the ranking on Done. */
  difficulty: number | null;
  onDifficulty: (value: number | null) => void;
  /** Primary button. Defaults to Done. A batch uses Next hike until the last one. */
  doneLabel?: string;
  /** Quiet line above the score, such as "3 of 12". */
  progressLabel?: string;
  /** Close control. Defaults to the same save as Done. */
  onDismiss?: () => void;
}

/**
 * How hard it was, as the site's segmented pill: five steps from forest green
 * to red-brown, filled up to the pick, which is ringed in ink. Tap a step to
 * pick it (tap it again to clear); only the picked step's name shows, so long
 * names never wrap.
 */
const PILL = 10;
function DifficultyBar({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const c = useColors();
  const ramp = difficultyRamp[useResolvedAppearance()];
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>HOW HARD WAS IT?</Text>
        <Text style={{ color: value ? ramp[value - 1] : c.fgFaint, fontFamily: fonts.uiSemibold, fontSize: 13 }}>
          {value ? DIFFICULTY_LABELS[value - 1] : 'Optional'}
        </Text>
      </View>
      <View accessibilityRole="adjustable" accessibilityLabel="Difficulty" style={{ flexDirection: 'row', gap: 3 }}>
        {DIFFICULTY_LABELS.map((label, i) => {
          const step = i + 1;
          const on = value != null && step <= value;
          const picked = value === step;
          return (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityState={{ selected: picked }}
              accessibilityLabel={label}
              onPress={() => {
                haptics.select();
                onChange(picked ? null : step);
              }}
              // A 44 pt tall target around a thin bar.
              style={{ flex: 1, height: 44, justifyContent: 'center' }}
            >
              <View
                style={{
                  borderWidth: 2,
                  borderColor: picked ? c.fg : 'transparent',
                  borderRadius: 4,
                  padding: 1,
                  marginVertical: -3,
                }}
              >
                <View
                  style={{
                    height: PILL,
                    backgroundColor: on ? ramp[i] : c.raised,
                    borderTopLeftRadius: i === 0 ? PILL / 2 : 0,
                    borderBottomLeftRadius: i === 0 ? PILL / 2 : 0,
                    borderTopRightRadius: i === 4 ? PILL / 2 : 0,
                    borderBottomRightRadius: i === 4 ? PILL / 2 : 0,
                  }}
                />
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 11 }}>Easy</Text>
        <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 11 }}>Very strenuous</Text>
      </View>
    </View>
  );
}

function Row({ entry, index, count, tone }: { entry: LeaderboardEntry; index: number; count: number; tone: string }) {
  const c = useColors();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(entry.isNew && !reduceMotion ? 0.94 : 1);
  // Closed until its stagger slot, so the rows around it are already in and slide apart.
  const [open, setOpen] = useState(!entry.isNew || reduceMotion);
  const [rankOn, setRankOn] = useState(!entry.isNew || reduceMotion);

  useEffect(() => {
    if (!entry.isNew || reduceMotion) return;
    const land = rowLandDelay(index);
    const openTimer = setTimeout(() => {
      setOpen(true);
      scale.value = withSpring(1, SPRING);
    }, land);
    const rankTimer = setTimeout(() => setRankOn(true), land + PEAK_GONE_MS);
    return () => {
      clearTimeout(openTimer);
      clearTimeout(rankTimer);
    };
  }, [entry.isNew, index, reduceMotion, scale]);

  const sprung = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const scoreLabel = formatRankScore(entry.score);
  // Same rule as the rankings list: the peak is up only while the rank is off.
  const showPeak = entry.isNew && open && !reduceMotion && !rankOn;

  return (
    <Animated.View
      layout={reduceMotion ? undefined : LinearTransition.springify().damping(20).stiffness(210)}
      style={open ? { overflow: 'hidden' } : { height: 0, overflow: 'hidden' }}
    >
      <Animated.View entering={entry.isNew ? undefined : FadeInDown.delay(ROW_BASE_MS + index * ROW_STAGGER_MS).springify().damping(20)} style={sprung}>
        {/* Layout stays on this plain View. The animated wrappers only move it. */}
        <View
          {...(entry.isNew
            ? {
                accessible: true,
                accessibilityLabel: `${entry.trail.name}, rank ${entry.ordinal}${count >= SCORE_FROM ? `, ${scoreLabel}` : ''}`,
              }
            : null)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: 14,
            paddingVertical: 11,
            borderRadius: 14,
            backgroundColor: entry.isNew ? withAlpha(tone, 0.16) : 'transparent',
            borderWidth: entry.isNew ? 1 : 0,
            borderColor: withAlpha(tone, 0.5),
          }}
        >
          <Text
            style={{
              width: 28,
              fontFamily: fonts.poster,
              fontSize: 20,
              lineHeight: 24,
              color: entry.isNew ? tone : c.fgFaint,
              opacity: rankOn ? 1 : 0,
            }}
          >
            {entry.ordinal}
          </Text>
          <Text numberOfLines={1} style={{ flex: 1, color: entry.isNew ? c.fg : c.fg2, fontFamily: entry.isNew ? fonts.uiSemibold : fonts.ui, fontSize: 15 }}>
            {entry.trail.name}
          </Text>
          {count >= SCORE_FROM ? (
            <Text style={{ color: entry.isNew ? tone : c.fgMuted, fontSize: 14, ...numericStyle('semibold') }}>{scoreLabel}</Text>
          ) : null}
          {showPeak ? <PeakMark height={22} style={{ left: 12, top: 12 }} /> : null}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

/** The score inside a ring in the bucket's color, which draws itself in as the number counts up. */
function ScoreDisc({ score, count, bucket, tone }: { score: number; count: number; bucket: Bucket; tone: string }) {
  const c = useColors();
  const reduceMotion = useReducedMotion();
  const size = 168;
  const stroke = 10;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const fraction = Math.max(0.04, Math.min(1, score / 10));
  const pop = useSharedValue(reduceMotion ? 1 : 0.86);
  useEffect(() => {
    if (reduceMotion) return;
    pop.value = withSequence(withTiming(1.04, { duration: 380, easing: Easing.out(Easing.cubic) }), withSpring(1, SPRING));
  }, [pop, reduceMotion]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const showScore = count >= SCORE_FROM;

  return (
    <Animated.View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, popStyle]}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={withAlpha(tone, 0.18)} strokeWidth={stroke} fill={withAlpha(tone, 0.07)} />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={tone}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - (showScore ? fraction : 1))}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {showScore ? (
        <CountUp value={score} format={(n) => formatRankScore(n)} duration={900} style={{ color: c.fg, fontSize: 48, lineHeight: 54, ...numericStyle('semibold') }} />
      ) : (
        <Text style={{ color: tone, fontFamily: fonts.displayExtraBold, fontSize: 26, lineHeight: 30 }}>{BUCKET_BANDS[bucket].label}</Text>
      )}
    </Animated.View>
  );
}

/**
 * Where a hike landed: the score still counts up inside the ring, the
 * launch-intro peak draws in on the new row, and that row opens so the ones
 * around it move aside. Done saves. The first hike in a bucket gets its own
 * moment instead of a one-row list.
 *
 * The peak geometry is lib/peakIntro.ts. DrawIn, CountUp and haptics are the
 * in-repo motion kit. The slot-in uses Reanimated's LinearTransition (MIT,
 * Software Mansion). Nothing is copied from LottieFiles or Shadertoy.
 * The ring keeps CountUp (900ms). Split-flap tiles read as a different
 * component inside the disc, so the odometer stays off this moment.
 */
export function LeaderboardReveal({
  entries,
  ordinalRank,
  score,
  bucket,
  count,
  trailName,
  onBack,
  onDone,
  difficulty,
  onDifficulty,
  doneLabel = 'Done',
  progressLabel,
  onDismiss,
}: LeaderboardRevealProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const tone = c[bucket];
  const label = BUCKET_BANDS[bucket].label;
  const first = count === 1;
  const newIndex = Math.max(0, entries.findIndex((entry) => entry.isNew));

  useEffect(() => {
    // A light tap when the rank takes the peak's place, not on every frame. Undo unmounts this and cancels it.
    const delay = reduceMotion ? 0 : rowLandDelay(newIndex) + PEAK_GONE_MS;
    const timer = setTimeout(() => haptics.tapLight(), delay);
    return () => clearTimeout(timer);
  }, [newIndex, reduceMotion]);

  return (
    <View style={{ flex: 1 }}>
      {/* Always a way out: closing here keeps the ranking, like Done. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={onDismiss ? 'Save and stop' : 'Close and save'}
        onPress={onDismiss ?? onDone}
        hitSlop={8}
        style={{
          width: 40,
          height: 40,
          borderRadius: 14,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.raised,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <X size={18} strokeWidth={1.75} color={c.fgMuted} />
      </Pressable>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
      <View style={{ alignItems: 'center', paddingTop: 4 }}>
        {progressLabel ? (
          <Text style={{ marginBottom: 6, color: c.fgMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.2 }}>
            {progressLabel}
          </Text>
        ) : null}
        <ScoreDisc score={score} count={count} bucket={bucket} tone={tone} />
        <Animated.Text
          entering={FadeIn.delay(200).duration(300)}
          numberOfLines={2}
          style={{ marginTop: 18, color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 26, lineHeight: 30, textAlign: 'center', paddingHorizontal: 12 }}
        >
          {trailName}
        </Animated.Text>
        <Animated.View entering={FadeIn.delay(280).duration(300)} style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: withAlpha(tone, 0.14) }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tone }} />
          <Text style={{ color: tone, fontFamily: fonts.uiSemibold, fontSize: 14 }}>
            {first ? `Your first ${label} hike` : `#${ordinalRank} of ${count} ${label}`}
          </Text>
        </Animated.View>
      </View>

      {first ? (
        <Animated.View
          entering={FadeInDown.delay(380).duration(360)}
          style={{ marginTop: 26, borderRadius: 18, borderWidth: 1, borderColor: c.raised, backgroundColor: c.surface, padding: 16 }}
        >
          <PeakMark height={28} delay={380} style={{ right: 12, top: 12 }} />
          <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Your list grows from here</Text>
          <Text style={{ marginTop: 6, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 }}>
            Next time you rate a hike {label}, Apex asks which was better and slots it in. Scores show once you have three.
          </Text>
        </Animated.View>
      ) : (
        <View style={{ marginTop: 22, borderRadius: 18, borderWidth: 1, borderColor: c.raised, backgroundColor: c.surface, padding: 6 }}>
          {entries.map((entry, index) => (
            <Row key={entry.trail.id} entry={entry} index={index} count={count} tone={tone} />
          ))}
        </View>
      )}

      </ScrollView>
      {/* Pinned, so Done never scrolls off however long the list is. */}
      <View style={{ paddingTop: 12, paddingBottom: Math.max(4, insets.bottom > 0 ? 0 : 8), borderTopWidth: 1, borderTopColor: c.raised }}>
        <DifficultyBar value={difficulty} onChange={onDifficulty} />
      </View>
      <PressScale
        to={0.97}
        haptic={false}
        accessibilityRole="button"
        accessibilityLabel={doneLabel}
        onPress={() => {
          haptics.success();
          onDone();
        }}
        style={{ marginTop: 14, backgroundColor: c.accent, borderRadius: 18, minHeight: 54, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{doneLabel}</Text>
      </PressScale>
      <Pressable accessibilityRole="button" onPress={onBack} hitSlop={8} style={{ alignSelf: 'center', marginTop: 12, minHeight: 36, justifyContent: 'center' }}>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 14 }}>{first ? 'Change rating' : 'Undo last pick'}</Text>
      </Pressable>
    </View>
  );
}
