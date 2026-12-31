import { useEffect } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg from 'react-native-svg';

import { DrawIn } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { PEAK_SHAPE, SNOW_CAP, type Pt } from '@/lib/peakIntro';

/**
 * The launch-intro peak, drawn once with the existing DrawIn stroke.
 * Geometry is PEAK_SHAPE and SNOW_CAP from lib/peakIntro.ts (this repo).
 * DrawIn is the in-repo motion kit. No Lottie and no external illustration.
 */
function stroke(pts: readonly Pt[]): { d: string; length: number } {
  let d = '';
  let length = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i]!;
    d += `${i === 0 ? 'M' : 'L'}${x} ${y}`;
    if (i > 0) {
      const [px, py] = pts[i - 1]!;
      length += Math.hypot(x - px, y - py);
    }
  }
  return { d, length: Math.ceil(length + 2) };
}

/** The ridge, without the collapsed base that folds back across the same line. */
const RIDGE = stroke(PEAK_SHAPE.slice(0, 4));
const SNOW = stroke(SNOW_CAP);
const VIEW_BOX = '-54 -18 188 124';
const ASPECT = 180 / 112;

export function PeakMark({
  height = 22,
  delay = 0,
  color,
  style,
}: {
  height?: number;
  delay?: number;
  /** Defaults to the text color; pass white over a picture. */
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(reduceMotion ? 0 : 1);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withDelay(delay + 720, withTiming(0, { duration: 220 }));
  }, [delay, opacity, reduceMotion]);

  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  if (reduceMotion) return null;

  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute' }, style, fade]}>
      <Svg width={height * ASPECT} height={height} viewBox={VIEW_BOX}>
        <DrawIn d={RIDGE.d} stroke={color ?? c.fg} strokeWidth={8} length={RIDGE.length} duration={640} delay={delay} />
        <DrawIn d={SNOW.d} stroke={color ?? c.fg} strokeWidth={6} length={SNOW.length} duration={360} delay={delay + 400} />
      </Svg>
    </Animated.View>
  );
}
