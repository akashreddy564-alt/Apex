import { useEffect, useMemo, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { ChevronDown, ChevronUp } from 'lucide-react-native';

import { SAGE } from '@/components/daily/theme';
import { useColors } from '@/hooks/useColors';
import { MAX_ELEV, type Reading } from '@/lib/peakline/puzzle';
import {
  BONE,
  GROUND,
  MOTION_MS,
  RESULT_BEAT_MS,
  ROCK,
  ROCK_CAP,
  ROCK_SHADE,
  SKY,
  peakPath,
  sceneMetrics,
  type ColumnFrame,
} from '@/lib/peakline/ridge';
import { SUMMIT_MS, apexPoint, columnProfile, mountainProfile } from '@/lib/peakline/summit';
import { fonts, numericStyle, typeScale } from '@/theme/tokens';

import { Sky } from './Sky';
import { SummitMorph } from './SummitMorph';

const EASE = Easing.out(Easing.cubic);
const FLAG_H = 16;
const ARROW_W = 12;
const ARROW_H = 8;

function move(to: number, duration = MOTION_MS) {
  return withTiming(to, { duration, easing: EASE });
}

function ArrowMark({ direction }: { direction: 'up' | 'down' }) {
  const d = direction === 'up' ? `M0 ${ARROW_H} L${ARROW_W / 2} 0 L${ARROW_W} ${ARROW_H} Z` : `M0 0 L${ARROW_W} 0 L${ARROW_W / 2} ${ARROW_H} Z`;
  return (
    <Svg width={ARROW_W} height={ARROW_H}>
      <Path d={d} fill={direction === 'up' ? SAGE : BONE} />
    </Svg>
  );
}

/** Pole on the center line, pennant symmetric about its midline. */
function FlagMark() {
  return (
    <View style={{ width: 12, height: FLAG_H }}>
      <View style={{ position: 'absolute', left: 0, top: 0, width: 2, height: FLAG_H, backgroundColor: BONE }} />
      <Svg width={10} height={8} style={{ position: 'absolute', left: 2, top: 2 }}>
        <Path d="M0 0 L10 4 L0 8 Z" fill={SAGE} />
      </Svg>
    </View>
  );
}

function useBarMotion({
  index,
  rock,
  reading,
  cue,
  won,
  quiet,
  reduce,
}: {
  index: number;
  rock: number;
  reading: Reading | null;
  cue: number;
  won: boolean;
  quiet: boolean;
  reduce: boolean;
}) {
  const shown = useSharedValue(rock);
  const nudge = useSharedValue(0);
  const arrow = useSharedValue(0);
  const lock = useSharedValue(won || reading === 'on' ? 1 : 0);
  const flag = useSharedValue(!won && reading === 'on' ? 1 : 0);
  const dir = useSharedValue(reading === 'lower' ? 1 : -1);
  const seenRock = useRef<number | null>(null);
  const seenCue = useRef<number | null>(null);

  useEffect(() => {
    if (seenRock.current === null || seenRock.current === rock) {
      seenRock.current = rock;
      shown.value = rock;
      return;
    }
    seenRock.current = rock;
    shown.value = reduce || quiet ? rock : move(rock);
  }, [quiet, reduce, rock, shown]);

  useEffect(() => {
    dir.value = reading === 'lower' ? 1 : -1;
    const locked = won || reading === 'on';
    const showFlag = !won && reading === 'on';
    if (seenCue.current === null) {
      seenCue.current = cue;
      lock.value = locked ? 1 : 0;
      flag.value = showFlag ? 1 : 0;
      return;
    }
    if (seenCue.current === cue) {
      if (won) {
        lock.value = move(1, 220);
        flag.value = move(0, 160);
      }
      return;
    }
    seenCue.current = cue;
    const delay = reduce || quiet ? 0 : index * RESULT_BEAT_MS;
    if (reading == null) {
      nudge.value = 0;
      arrow.value = withDelay(delay, move(0, 160));
      lock.value = withDelay(delay, move(won ? 1 : 0, 160));
      flag.value = withDelay(delay, move(0, 160));
      return;
    }
    if (reduce || quiet) {
      nudge.value = 0;
      arrow.value = reading === 'on' ? 0 : withDelay(delay, withSequence(move(1, 140), move(0, 180)));
      lock.value = withDelay(delay, move(locked ? 1 : 0, 200));
      flag.value = withDelay(delay, move(showFlag ? 1 : 0, 200));
      return;
    }
    if (reading === 'higher' || reading === 'lower') {
      const travel = reading === 'higher' ? -8 : 8;
      nudge.value = withDelay(delay, withSequence(move(travel, 150), withTiming(0, { duration: 160, easing: Easing.inOut(Easing.cubic) })));
      arrow.value = withDelay(delay, withSequence(move(1, 140), move(0, 170)));
      lock.value = withDelay(delay, move(0, 140));
      flag.value = withDelay(delay, move(0, 140));
      return;
    }
    nudge.value = withDelay(delay, withSequence(move(-2, 90), move(0, 180)));
    arrow.value = withDelay(delay, move(0, 80));
    lock.value = withDelay(delay, move(1));
    flag.value = withDelay(delay, won ? move(0, 140) : move(1));
  }, [arrow, cue, dir, flag, index, lock, nudge, quiet, reading, reduce, won]);

  return { shown, nudge, arrow, lock, flag, dir };
}

function Bar({
  frame,
  reading,
  cue,
  won,
  quiet,
  reduce,
}: {
  frame: ColumnFrame;
  reading: Reading | null;
  cue: number;
  won: boolean;
  quiet: boolean;
  reduce: boolean;
}) {
  const { shown, nudge, arrow, lock, flag, dir } = useBarMotion({
    index: frame.index,
    rock: frame.rock,
    reading,
    cue,
    won,
    quiet,
    reduce,
  });
  const baseSV = useSharedValue(frame.base);
  useEffect(() => {
    baseSV.value = frame.base;
  }, [baseSV, frame.base]);

  const body = useAnimatedStyle(() => ({
    height: shown.value,
    top: baseSV.value - shown.value + nudge.value,
  }));
  const wash = useAnimatedStyle(() => ({ opacity: lock.value }));
  const arrowStyle = useAnimatedStyle(() => ({
    opacity: arrow.value,
    transform: [{ translateY: reduce ? 0 : dir.value * arrow.value * 8 }],
  }));
  const shade = frame.width / 2;
  const peak = peakPath(frame.width, frame.cap);

  return (
    <Animated.View style={[{ position: 'absolute', left: frame.x, width: frame.width }, body]}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <View style={{ width: shade, backgroundColor: ROCK_SHADE }} />
        <View style={{ width: frame.width - shade, backgroundColor: ROCK }} />
      </View>
      <Svg width={frame.width} height={frame.cap} style={{ position: 'absolute', left: 0, top: 0 }}>
        <Path d={peak} fill={ROCK_CAP} />
      </Svg>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: frame.cap, bottom: 0, backgroundColor: SAGE }, wash]} />
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0 }, wash]}>
        <Svg width={frame.width} height={frame.cap}>
          <Path d={peak} fill={SAGE} />
        </Svg>
      </Animated.View>
      {reading === 'higher' || reading === 'lower' ? (
        <Animated.View
          pointerEvents="none"
          style={[{ position: 'absolute', top: reading === 'higher' ? -ARROW_H - 4 : 2, left: (frame.width - ARROW_W) / 2 }, arrowStyle]}
        >
          <ArrowMark direction={reading === 'higher' ? 'up' : 'down'} />
        </Animated.View>
      ) : null}
      {won ? null : <LockFlag progress={flag} reduce={reduce} />}
    </Animated.View>
  );
}

function LockFlag({ progress, reduce }: { progress: SharedValue<number>; reduce: boolean }) {
  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: reduce
      ? []
      : [{ translateY: ((1 - progress.value) * FLAG_H) / 2 }, { scaleY: progress.value }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -FLAG_H, left: 0, right: 0, alignItems: 'center' }, style]}>
      <FlagMark />
    </Animated.View>
  );
}

function PlantedFlag({ left, top, play, reduce, delay }: { left: number; top: number; play: boolean; reduce: boolean; delay: number }) {
  const scale = useSharedValue(play && !reduce ? 0 : 1);
  const opacity = useSharedValue(reduce ? 0 : 1);
  useEffect(() => {
    if (reduce) {
      scale.value = 1;
      opacity.value = move(1, 220);
      return;
    }
    if (!play) {
      scale.value = 1;
      opacity.value = 1;
      return;
    }
    scale.value = 0;
    opacity.value = 1;
    scale.value = withDelay(delay, move(1));
  }, [delay, opacity, play, reduce, scale]);
  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: reduce ? [] : [{ translateY: ((1 - scale.value) * FLAG_H) / 2 }, { scaleY: scale.value }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top, left }, style]}>
      <FlagMark />
    </Animated.View>
  );
}

function Controls({
  frames,
  values,
  readings,
  onNudge,
}: {
  frames: readonly ColumnFrame[];
  values: readonly number[];
  readings: readonly (Reading | null)[] | null;
  onNudge: (index: number, direction: -1 | 1) => void;
}) {
  const c = useColors();
  return (
    <View style={{ height: 108, marginTop: 8 }}>
      {frames.map((frame) => {
        const reading = readings?.[frame.index] ?? null;
        const locked = reading === 'on';
        const word = reading === 'higher' ? 'Higher' : reading === 'lower' ? 'Lower' : reading === 'on' ? 'Right' : ' ';
        return (
          <View key={frame.index} style={{ position: 'absolute', left: frame.x, width: frame.width, top: 0, alignItems: 'center' }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Bar ${frame.index + 1}, raise`}
              accessibilityState={{ disabled: locked }}
              disabled={locked}
              hitSlop={4}
              onPress={() => onNudge(frame.index, 1)}
              style={{ height: 36, alignItems: 'center', justifyContent: 'center', opacity: locked ? 0.28 : 1 }}
            >
              <ChevronUp size={18} color={c.fg} strokeWidth={1.75} />
            </Pressable>
            <Text style={{ color: c.fg, fontSize: typeScale.caption, lineHeight: 16, ...numericStyle('semibold') }}>{Math.round(values[frame.index] ?? 0)}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Bar ${frame.index + 1}, lower`}
              accessibilityState={{ disabled: locked }}
              disabled={locked}
              hitSlop={4}
              onPress={() => onNudge(frame.index, -1)}
              style={{ height: 36, alignItems: 'center', justifyContent: 'center', opacity: locked ? 0.28 : 1 }}
            >
              <ChevronDown size={18} color={c.fg} strokeWidth={1.75} />
            </Pressable>
            <Text style={{ height: 16, lineHeight: 16, color: reading === 'on' ? SAGE : c.fg, fontFamily: fonts.uiMedium, fontSize: typeScale.caption }}>
              {word}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Six faceted columns on one baseline. A reading lifts the column, drops it,
 * or fills it sage and scales a flag up from the tip. Solving morphs the
 * columns into one smooth mountain.
 */
export function Mountain({
  heights,
  readings,
  cue,
  won,
  width,
  height,
  breathe = false,
  quiet = false,
  onNudge,
}: {
  heights: readonly number[];
  readings: readonly (Reading | null)[] | null;
  cue: number;
  won: boolean;
  width: number;
  height: number;
  breathe?: boolean;
  quiet?: boolean;
  onNudge?: (index: number, direction: -1 | 1) => void;
}) {
  const reduce = useReducedMotion();
  const scene = sceneMetrics(heights, width, height, MAX_ELEV);
  const apex = apexPoint(scene.frames);
  const outlines = useMemo(
    () => ({
      start: columnProfile(scene.frames, scene.width),
      end: mountainProfile(scene.frames, scene.width),
    }),
    [height, heights, width],
  );
  const morph = useSharedValue(won && (quiet || reduce) ? 1 : 0);
  const morphFade = useSharedValue(1);
  const drift = useSharedValue(0);

  useEffect(() => {
    if (!won) {
      morph.value = 0;
      morphFade.value = 1;
      return;
    }
    if (quiet) {
      morph.value = 1;
      morphFade.value = 1;
      return;
    }
    if (reduce) {
      morph.value = 1;
      morphFade.value = 0;
      morphFade.value = move(1, 220);
      return;
    }
    morphFade.value = 1;
    morph.value = 0;
    morph.value = withTiming(1, { duration: SUMMIT_MS, easing: Easing.inOut(Easing.cubic) });
  }, [morph, morphFade, quiet, reduce, won]);

  useEffect(() => {
    if (!breathe || reduce) {
      drift.value = 0;
      return;
    }
    drift.value = withRepeat(withSequence(withTiming(-1, { duration: 2800, easing: Easing.inOut(Easing.cubic) }), withTiming(1, { duration: 2800, easing: Easing.inOut(Easing.cubic) })), -1, true);
  }, [breathe, drift, reduce]);
  const driftStyle = useAnimatedStyle(() => ({ transform: [{ translateY: drift.value }] }));
  const fadeStyle = useAnimatedStyle(() => ({ opacity: morphFade.value }));

  return (
    <View>
      <View accessibilityLabel="Ridge" style={{ width, height, borderRadius: 12, overflow: 'hidden', backgroundColor: SKY }}>
        <Sky width={width} height={height} />
        <Animated.View style={[{ width, height }, driftStyle]}>
          {won
            ? null
            : scene.frames.map((frame) => (
                <Bar
                  key={frame.index}
                  frame={frame}
                  reading={readings?.[frame.index] ?? null}
                  cue={cue}
                  won={won}
                  quiet={quiet}
                  reduce={!!reduce}
                />
              ))}
          {won ? (
            <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width, height }, fadeStyle]}>
              <SummitMorph progress={morph} start={outlines.start} end={outlines.end} base={scene.base} width={width} height={height} />
            </Animated.View>
          ) : null}
          {won && apex ? (
            <PlantedFlag left={apex.x - 1} top={apex.y - FLAG_H} play={!quiet} reduce={!!reduce} delay={quiet || reduce ? 0 : SUMMIT_MS} />
          ) : null}
        </Animated.View>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: scene.base, height: scene.ground, backgroundColor: GROUND }} />
      </View>
      {onNudge && !won ? <Controls frames={scene.frames} values={heights} readings={readings} onNudge={onNudge} /> : null}
    </View>
  );
}
