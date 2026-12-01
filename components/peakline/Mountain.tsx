import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { ChevronDown, ChevronUp } from 'lucide-react-native';

import { SAGE } from '@/components/daily/theme';
import { useColors } from '@/hooks/useColors';
import { MAX_ELEV, type Reading } from '@/lib/peakline/puzzle';
import {
  GROUND,
  RESULT_BEAT_MS,
  ROCK,
  ROCK_CAP,
  ROCK_SHADE,
  SKY_BOTTOM,
  SNOW,
  crestPath,
  sceneMetrics,
  summitPath,
  uniquePeak,
  type ColumnFrame,
} from '@/lib/peakline/ridge';
import { fonts, numericStyle } from '@/theme/tokens';

import { Sky } from './Sky';

const POLE = '#E7E2D6';

function FlagGraphic({ size }: { size: number }) {
  const pole = 22 * size;
  return (
    <View style={{ width: 14 * size, height: pole }}>
      <View style={{ position: 'absolute', left: 0, top: 0, width: 1.5, height: pole, backgroundColor: POLE }} />
      <View
        style={{
          position: 'absolute',
          left: 1.5,
          top: 1,
          width: 0,
          height: 0,
          borderTopWidth: 4 * size,
          borderBottomWidth: 4 * size,
          borderLeftWidth: 8 * size,
          borderTopColor: 'transparent',
          borderBottomColor: 'transparent',
          borderLeftColor: SAGE,
        }}
      />
    </View>
  );
}

function useBarMotion({
  index,
  value,
  reading,
  cue,
  won,
  quiet,
  reduce,
}: {
  index: number;
  value: number;
  reading: Reading | null;
  cue: number;
  won: boolean;
  quiet: boolean;
  reduce: boolean;
}) {
  const scale = useSharedValue(Math.max(0.05, value / MAX_ELEV));
  const nudge = useSharedValue(0);
  const arrow = useSharedValue(0);
  const lock = useSharedValue(won || reading === 'on' ? 1 : 0);
  const mini = useSharedValue(!won && reading === 'on' ? 1 : 0);
  const dir = useSharedValue(reading === 'lower' ? 1 : -1);
  const seenValue = useRef(value);
  const seenCue = useRef<number | null>(null);

  useEffect(() => {
    const next = Math.max(0.05, value / MAX_ELEV);
    if (seenValue.current === value) {
      scale.value = next;
      return;
    }
    seenValue.current = value;
    scale.value = reduce || quiet ? next : withSpring(next, { damping: 16, stiffness: 220, mass: 0.55 });
  }, [quiet, reduce, scale, value]);

  useEffect(() => {
    dir.value = reading === 'lower' ? 1 : -1;
    const locked = won || reading === 'on';
    const showMini = !won && reading === 'on';
    if (seenCue.current === null) {
      seenCue.current = cue;
      lock.value = locked ? 1 : 0;
      mini.value = showMini ? 1 : 0;
      return;
    }
    if (seenCue.current === cue) {
      if (won) {
        lock.value = withTiming(1, { duration: 160 });
        mini.value = withTiming(0, { duration: 120 });
      }
      return;
    }
    seenCue.current = cue;
    const delay = reduce || quiet ? 0 : index * RESULT_BEAT_MS;
    if (reading == null) {
      nudge.value = 0;
      arrow.value = withDelay(delay, withTiming(0, { duration: 80 }));
      lock.value = withDelay(delay, withTiming(won ? 1 : 0, { duration: 120 }));
      mini.value = withDelay(delay, withTiming(0, { duration: 80 }));
      return;
    }
    if (reduce || quiet) {
      nudge.value = 0;
      arrow.value =
        reading === 'on'
          ? 0
          : withDelay(delay, withSequence(withTiming(1, { duration: 140 }), withDelay(160, withTiming(0, { duration: 200 }))));
      lock.value = withDelay(delay, withTiming(locked ? 1 : 0, { duration: 180 }));
      mini.value = withDelay(delay, withTiming(showMini ? 1 : 0, { duration: 180 }));
      return;
    }
    if (reading === 'higher') {
      nudge.value = withDelay(delay, withSequence(withTiming(-22, { duration: 150 }), withSpring(0, { damping: 12, stiffness: 210 })));
      arrow.value = withDelay(delay, withSequence(withTiming(1, { duration: 90 }), withDelay(220, withTiming(0, { duration: 280 }))));
      lock.value = withDelay(delay, withTiming(0, { duration: 100 }));
      mini.value = withDelay(delay, withTiming(0, { duration: 80 }));
    } else if (reading === 'lower') {
      nudge.value = withDelay(delay, withSequence(withTiming(14, { duration: 150 }), withSpring(0, { damping: 12, stiffness: 210 })));
      arrow.value = withDelay(delay, withSequence(withTiming(1, { duration: 90 }), withDelay(220, withTiming(0, { duration: 280 }))));
      lock.value = withDelay(delay, withTiming(0, { duration: 100 }));
      mini.value = withDelay(delay, withTiming(0, { duration: 80 }));
    } else {
      nudge.value = withDelay(delay, withSequence(withTiming(-6, { duration: 80 }), withSpring(0, { damping: 8, stiffness: 280, mass: 0.55 })));
      arrow.value = withDelay(delay, withTiming(0, { duration: 60 }));
      lock.value = withDelay(delay, withTiming(1, { duration: 140 }));
      mini.value = withDelay(delay, won ? withTiming(0, { duration: 80 }) : withSpring(1, { damping: 9, stiffness: 190 }));
    }
  }, [arrow, cue, dir, index, lock, mini, nudge, quiet, reading, reduce, won]);

  return { scale, nudge, arrow, lock, mini, dir };
}

function Bar({
  frame,
  plot,
  value,
  reading,
  cue,
  won,
  apex,
  quiet,
  reduce,
}: {
  frame: ColumnFrame;
  plot: number;
  value: number;
  reading: Reading | null;
  cue: number;
  won: boolean;
  apex: boolean;
  quiet: boolean;
  reduce: boolean;
}) {
  const { scale, nudge, arrow, lock, mini, dir } = useBarMotion({ index: frame.index, value, reading, cue, won, quiet, reduce });
  const plotSV = useSharedValue(plot);
  const baseSV = useSharedValue(frame.base);
  const snow = useSharedValue(apex ? 1 : 0);
  const snowSeen = useRef(false);
  const capH = Math.min(14, Math.max(6, frame.width * 0.42));

  useEffect(() => {
    plotSV.value = plot;
    baseSV.value = frame.base;
  }, [baseSV, frame.base, plot, plotSV]);

  useEffect(() => {
    if (!snowSeen.current) {
      snowSeen.current = true;
      snow.value = apex ? 1 : 0;
      return;
    }
    snow.value = reduce || quiet ? (apex ? 1 : 0) : withSpring(apex ? 1 : 0, { damping: 12, stiffness: 200 });
  }, [apex, quiet, reduce, snow]);

  const body = useAnimatedStyle(() => {
    const rock = Math.max(capH + 8, plotSV.value * scale.value);
    return { height: rock, top: baseSV.value - rock + nudge.value };
  });
  const wash = useAnimatedStyle(() => ({ opacity: lock.value * 0.45 }));
  const capColor = useAnimatedStyle(() => ({
    borderBottomColor: interpolateColor(lock.value, [0, 1], [ROCK_CAP, SAGE]),
  }));
  const arrowStyle = useAnimatedStyle(() => ({
    opacity: arrow.value,
    transform: [{ translateY: reduce ? 0 : dir.value * (4 + arrow.value * 26) }],
  }));
  const miniStyle = useAnimatedStyle(() => ({
    opacity: mini.value,
    transform: [{ translateY: reduce ? 0 : (1 - mini.value) * -8 }, { scale: reduce ? 1 : 0.45 + mini.value * 0.55 }],
  }));
  const snowStyle = useAnimatedStyle(() => ({
    opacity: snow.value,
    transform: [{ scale: 0.7 + snow.value * 0.3 }],
  }));

  const half = frame.width / 2;
  const snowHalf = Math.min(7, frame.width * 0.26);

  return (
    <Animated.View style={[{ position: 'absolute', left: frame.x, width: frame.width }, body]}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <View style={{ width: '22%', backgroundColor: ROCK_SHADE }} />
        <View style={{ flex: 1, backgroundColor: ROCK }} />
      </View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, top: capH, backgroundColor: SAGE }, wash]} />
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: 0,
            left: half,
            width: 0,
            height: 0,
            borderLeftWidth: half,
            borderRightWidth: half,
            borderBottomWidth: capH,
            borderLeftColor: 'transparent',
            borderRightColor: 'transparent',
          },
          capColor,
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: -2,
            left: half,
            width: 0,
            height: 0,
            borderLeftWidth: snowHalf,
            borderRightWidth: snowHalf,
            borderBottomWidth: snowHalf,
            borderLeftColor: 'transparent',
            borderRightColor: 'transparent',
            borderBottomColor: SNOW,
          },
          snowStyle,
        ]}
      />
      {reading === 'higher' || reading === 'lower' ? (
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' }, arrowStyle]}>
          {reading === 'lower' ? (
            <ChevronDown size={26} color={SNOW} strokeWidth={1.75} />
          ) : (
            <ChevronUp size={26} color={SAGE} strokeWidth={1.75} />
          )}
        </Animated.View>
      ) : null}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -16, left: 0, right: 0, alignItems: 'center' }, miniStyle]}>
        <FlagGraphic size={0.7} />
      </Animated.View>
      {won && apex ? <SummitFlag play={!quiet} reduce={reduce} /> : null}
    </Animated.View>
  );
}

function SummitFlag({ play, reduce }: { play: boolean; reduce: boolean }) {
  const drop = useSharedValue(reduce || !play ? 0 : -34);
  const opacity = useSharedValue(reduce ? 0 : 1);
  useEffect(() => {
    if (reduce) {
      drop.value = 0;
      opacity.value = withTiming(1, { duration: 220 });
      return;
    }
    if (!play) {
      drop.value = 0;
      opacity.value = 1;
      return;
    }
    drop.value = withSpring(0, { damping: 11, stiffness: 160, mass: 0.7 });
  }, [drop, opacity, play, reduce]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: drop.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -28, left: 0, right: 0, alignItems: 'center' }, style]}>
      <FlagGraphic size={1} />
    </Animated.View>
  );
}

function SummitFill({
  d,
  crest,
  width,
  height,
  won,
  quiet,
  reduce,
}: {
  d: string;
  crest: string;
  width: number;
  height: number;
  won: boolean;
  quiet: boolean;
  reduce: boolean;
}) {
  const animate = won && !quiet && !reduce;
  const opacity = useSharedValue(animate ? 0 : won ? 1 : 0);
  const rise = useSharedValue(animate ? 0.84 : 1);
  const seen = useRef(false);
  useEffect(() => {
    if (!won) {
      if (seen.current) {
        opacity.value = withTiming(0, { duration: 160 });
        rise.value = 0.86;
      }
      seen.current = false;
      return;
    }
    if (seen.current) return;
    seen.current = true;
    if (quiet) {
      opacity.value = 1;
      rise.value = 1;
      return;
    }
    if (reduce) {
      opacity.value = withTiming(1, { duration: 220 });
      rise.value = 1;
      return;
    }
    opacity.value = 0;
    rise.value = 0.84;
    opacity.value = withTiming(1, { duration: 520 });
    rise.value = withDelay(30, withSpring(1, { damping: 14, stiffness: 130 }));
  }, [opacity, quiet, reduce, rise, won]);
  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: ((1 - rise.value) * height) / 2 }, { scaleY: rise.value }],
  }));
  if (!d) return null;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width, height }, style]}>
      <Svg width={width} height={height}>
        <Path d={d} fill="rgba(139, 154, 109, 0.78)" />
        <Path d={crest} fill="none" stroke={SAGE} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
}

function Flake({ index, width }: { index: number; width: number }) {
  const y = useSharedValue(-10);
  const opacity = useSharedValue(0);
  useEffect(() => {
    y.value = withDelay(index * 46, withTiming(150, { duration: 1100, easing: Easing.out(Easing.quad) }));
    opacity.value = withDelay(index * 46, withSequence(withTiming(0.85, { duration: 160 }), withDelay(620, withTiming(0, { duration: 280 }))));
  }, [index, opacity, y]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: y.value }] }));
  const left = 10 + ((index * 47) % Math.max(24, width - 20));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left, top: 6, width: 3, height: 3, borderRadius: 2, backgroundColor: index % 3 === 0 ? SAGE : SNOW }, style]} />;
}

function Sweep({ width, height }: { width: number; height: number }) {
  const x = useSharedValue(-width * 0.4);
  useEffect(() => {
    x.value = withTiming(width, { duration: 1400, easing: Easing.inOut(Easing.cubic) });
  }, [width, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, width: width * 0.36, height, backgroundColor: 'rgba(244, 241, 234, 0.16)' }, style]} />;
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
    <View style={{ height: 104, marginTop: 6 }}>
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
              style={{ height: 32, alignItems: 'center', justifyContent: 'center', opacity: locked ? 0.28 : 1 }}
            >
              <ChevronUp size={20} color={c.fg} strokeWidth={1.75} />
            </Pressable>
            <Text style={{ color: c.fg, fontSize: 13, ...numericStyle('semibold') }}>{Math.round(values[frame.index] ?? 0)}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Bar ${frame.index + 1}, lower`}
              accessibilityState={{ disabled: locked }}
              disabled={locked}
              hitSlop={4}
              onPress={() => onNudge(frame.index, -1)}
              style={{ height: 32, alignItems: 'center', justifyContent: 'center', opacity: locked ? 0.28 : 1 }}
            >
              <ChevronDown size={20} color={c.fg} strokeWidth={1.75} />
            </Pressable>
            <Text
              style={{
                height: 16,
                lineHeight: 16,
                color: reading === 'on' ? SAGE : c.fg,
                fontFamily: fonts.uiMedium,
                fontSize: 11,
              }}
            >
              {word}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Six bars as a ridge. Raising a bar grows the column. A reading lifts it,
 * drops it, or locks it sage with a small flag. The summit fills the face
 * and plants the flag.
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
  const apex = uniquePeak(heights);
  const fill = summitPath(scene.frames);
  const crest = crestPath(scene.frames);
  const celebrate = won && !quiet && !reduce;
  const drift = useSharedValue(0);

  useEffect(() => {
    if (!breathe || reduce) {
      drift.value = 0;
      return;
    }
    drift.value = withRepeat(withSequence(withTiming(-2, { duration: 2400 }), withTiming(2, { duration: 2400 })), -1, true);
  }, [breathe, drift, reduce]);

  const driftStyle = useAnimatedStyle(() => ({ transform: [{ translateY: drift.value }] }));

  return (
    <View>
      <View accessibilityLabel="Ridge" style={{ width, height, borderRadius: 12, overflow: 'hidden', backgroundColor: SKY_BOTTOM }}>
        <Sky width={width} height={height} />
        <Animated.View style={[{ width, height }, driftStyle]}>
          <SummitFill d={fill} crest={crest} width={width} height={height} won={won} quiet={quiet} reduce={!!reduce} />
          {scene.frames.map((frame) => (
            <Bar
              key={frame.index}
              frame={frame}
              plot={scene.plot}
              value={heights[frame.index] ?? 1}
              reading={readings?.[frame.index] ?? null}
              cue={cue}
              won={won}
              apex={apex === frame.index}
              quiet={quiet}
              reduce={!!reduce}
            />
          ))}
        </Animated.View>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: scene.base, height: scene.ground, backgroundColor: GROUND }} />
        {celebrate ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {Array.from({ length: 12 }, (_, index) => (
              <Flake key={index} index={index} width={width} />
            ))}
            <Sweep width={width} height={height} />
          </View>
        ) : null}
      </View>
      {onNudge && !won ? <Controls frames={scene.frames} values={heights} readings={readings} onNudge={onNudge} /> : null}
    </View>
  );
}
