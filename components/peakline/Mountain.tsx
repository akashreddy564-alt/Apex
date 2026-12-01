import { useEffect, useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { SAGE } from '@/components/daily/theme';
import { MAX_ELEV, type Reading } from '@/lib/peakline/puzzle';

const SNOW = '#F4F1EA';
const POLE = '#E7E2D6';

export function ridgePoints(heights: readonly number[], width: number, height: number): { x: number; y: number }[] {
  const padX = width < 180 ? 6 : 18;
  const top = width < 180 ? 14 : 28;
  const base = height - (width < 180 ? 8 : 18);
  return heights.map((value, index) => ({
    x: padX + (index / Math.max(1, heights.length - 1)) * (width - padX * 2),
    y: base - (Math.max(0, value) / MAX_ELEV) * (base - top),
  }));
}

export function ridgeFill(points: readonly { x: number; y: number }[], base: number): string {
  if (points.length === 0) return '';
  const line = points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');
  const last = points[points.length - 1]!;
  const first = points[0]!;
  return `${line} L${last.x.toFixed(1)} ${base} L${first.x.toFixed(1)} ${base} Z`;
}

function peakIndex(heights: readonly number[]): number {
  let peak = 0;
  for (let index = 1; index < heights.length; index++) if (heights[index]! > heights[peak]!) peak = index;
  return peak;
}

/** Distant ranges. Fixed, so they never give away today's line. */
function mistPath(width: number, height: number, lift: number): string {
  const base = height - 10;
  const y = (fraction: number) => base - lift - fraction * 36;
  return `M0 ${base} L0 ${y(0.4)} Q${width * 0.18} ${y(0.9)} ${width * 0.34} ${y(0.45)} T${width * 0.62} ${y(0.7)} T${width} ${y(0.3)} L${width} ${base} Z`;
}

function Vertex({
  x,
  y,
  reading,
  cue,
  won,
}: {
  x: number;
  y: number;
  reading: Reading | null;
  cue: number;
  won: boolean;
}) {
  const reduce = useReducedMotion();
  const shift = useSharedValue(0);
  const glow = useSharedValue(reading === 'on' || won ? 0.7 : 0);
  useEffect(() => {
    if (reduce || cue === 0) {
      glow.value = reading === 'on' || won ? 0.7 : 0;
      return;
    }
    if (reading === 'higher') shift.value = withSequence(withTiming(-12, { duration: 160 }), withSpring(0, { damping: 12, stiffness: 220 }));
    else if (reading === 'lower') shift.value = withSequence(withTiming(12, { duration: 160 }), withSpring(0, { damping: 12, stiffness: 220 }));
    else if (reading === 'on') glow.value = withSequence(withTiming(1, { duration: 160 }), withTiming(0.7, { duration: 280 }));
  }, [cue, glow, reading, reduce, shift, won]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: shift.value }] }));
  const halo = useAnimatedStyle(() => ({ opacity: glow.value }));
  return (
    <Animated.View style={[{ position: 'absolute', left: x - 8, top: y - 8, width: 16, height: 16 }, style]}>
      <Animated.View
        style={[
          { position: 'absolute', left: -6, top: -6, width: 28, height: 28, borderRadius: 14, backgroundColor: SAGE },
          halo,
        ]}
      />
      <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: reading === 'on' || won ? SAGE : SNOW, borderWidth: 1, borderColor: '#141614' }} />
    </Animated.View>
  );
}

function Flag({ x, y, play }: { x: number; y: number; play: boolean }) {
  const reduce = useReducedMotion();
  const drop = useSharedValue(reduce || !play ? 0 : -28);
  useEffect(() => {
    if (!play) return;
    drop.value = reduce ? 0 : withSpring(0, { damping: 11, stiffness: 160, mass: 0.7 });
  }, [drop, play, reduce]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: drop.value }] }));
  if (!play) return null;
  return (
    <Animated.View style={[{ position: 'absolute', left: x - 1, top: y - 28, width: 18, height: 30 }, style]}>
      <View style={{ position: 'absolute', left: 0, top: 0, width: 1.5, height: 28, backgroundColor: POLE }} />
      <View style={{ position: 'absolute', left: 1.5, top: 1, width: 0, height: 0, borderTopWidth: 5, borderBottomWidth: 5, borderLeftWidth: 10, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: SAGE }} />
    </Animated.View>
  );
}

function Snow({ play, width }: { play: boolean; width: number }) {
  const reduce = useReducedMotion();
  if (!play || reduce) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: 14 }, (_, index) => (
        <Flake key={index} index={index} width={width} />
      ))}
    </View>
  );
}

function Flake({ index, width }: { index: number; width: number }) {
  const y = useSharedValue(-8);
  const opacity = useSharedValue(0);
  useEffect(() => {
    y.value = withDelay(index * 50, withTiming(150, { duration: 1200, easing: Easing.out(Easing.quad) }));
    opacity.value = withDelay(index * 50, withSequence(withTiming(0.9, { duration: 180 }), withDelay(700, withTiming(0, { duration: 320 }))));
  }, [index, opacity, y]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: y.value }] }));
  const left = 12 + ((index * 47) % Math.max(40, width - 24));
  return <Animated.View style={[{ position: 'absolute', left, top: 8, width: 4, height: 4, borderRadius: 2, backgroundColor: index % 2 ? SNOW : SAGE }, style]} />;
}

function Sunrise({ play, width, height }: { play: boolean; width: number; height: number }) {
  const reduce = useReducedMotion();
  const x = useSharedValue(-width);
  useEffect(() => {
    if (!play || reduce) return;
    x.value = withTiming(width, { duration: 1500, easing: Easing.inOut(Easing.cubic) });
  }, [play, reduce, width, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  if (!play || reduce) return null;
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, width: width * 0.42, height, backgroundColor: 'rgba(237, 214, 170, 0.22)' }, style]} />;
}

/**
 * The ridge as a mountain. Background ranges stay generic. The foreground
 * is the sketch. A win plants the flag on the high point.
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
}: {
  heights: readonly number[];
  readings: readonly (Reading | null)[] | null;
  cue: number;
  won: boolean;
  width: number;
  height: number;
  breathe?: boolean;
  quiet?: boolean;
}) {
  const sky = useId().replace(/:/g, '');
  const reduce = useReducedMotion();
  const drift = useSharedValue(0);
  useEffect(() => {
    if (!breathe || reduce) return;
    drift.value = withRepeat(withSequence(withTiming(-2, { duration: 2400 }), withTiming(2, { duration: 2400 })), -1, true);
  }, [breathe, drift, reduce]);
  const driftStyle = useAnimatedStyle(() => ({ transform: [{ translateY: drift.value }] }));
  const points = useMemo(() => ridgePoints(heights, width, height), [height, heights, width]);
  const base = height - (width < 180 ? 8 : 18);
  const fill = ridgeFill(points, base);
  const crest = points[peakIndex(heights)] ?? points[0];
  const snow = crest
    ? `M${(crest.x - 14).toFixed(1)} ${(crest.y + 16).toFixed(1)} L${crest.x.toFixed(1)} ${crest.y.toFixed(1)} L${(crest.x + 16).toFixed(1)} ${(crest.y + 18).toFixed(1)} Z`
    : '';

  return (
    <View style={{ width, height, borderRadius: 12, overflow: 'hidden', backgroundColor: '#101614' }}>
      <Animated.View style={driftStyle}>
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#1A2420" />
              <Stop offset="1" stopColor="#0C0E0D" />
            </LinearGradient>
          </Defs>
          <Path d={`M0 0 H${width} V${height} H0 Z`} fill={`url(#${sky})`} />
          <Path d={mistPath(width, height, 8)} fill="#2C3834" />
          <Path d={mistPath(width, height, 28)} fill="#24302C" />
          <Path d={fill} fill="#1C2824" stroke={SAGE} strokeWidth={2} strokeLinejoin="round" />
          {won ? <Path d={snow} fill={SNOW} /> : null}
        </Svg>
      </Animated.View>
      <Sunrise play={won} width={width} height={height} />
      <Snow play={won} width={width} />
      {quiet
        ? null
        : points.map((point, index) => (
            <Vertex key={index} x={point.x} y={point.y} reading={readings?.[index] ?? null} cue={cue} won={won} />
          ))}
      {crest && !quiet ? <Flag x={crest.x} y={crest.y} play={won} /> : null}
    </View>
  );
}
