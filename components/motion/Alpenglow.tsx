import { useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

import { useColors } from '@/hooks/useColors';
import { rngFor } from '@/lib/daily/random';
import { withAlpha } from '@/theme/color';

/** One ridgeline as a filled path from `baseY`, with peaks drawn from `rng`. */
function ridge(rng: () => number, width: number, height: number, baseY: number, amp: number, peaks: number): string {
  const step = width / peaks;
  let d = `M0 ${height} L0 ${baseY - rng() * amp * 0.5}`;
  for (let i = 0; i < peaks; i++) {
    const x0 = i * step;
    const peakX = x0 + step * (0.3 + rng() * 0.4);
    const peakY = baseY - amp * (0.45 + rng() * 0.55);
    const endY = baseY - rng() * amp * 0.35;
    d += ` L${peakX.toFixed(1)} ${peakY.toFixed(1)} L${(x0 + step).toFixed(1)} ${endY.toFixed(1)}`;
  }
  return `${d} L${width} ${height} Z`;
}

/** How far each ridge (far to near) moves per point of scroll: nearer moves more. */
const PULL = [0.18, 0.42, 0.7] as const;
const DRIFT = [0.55, 0.4, 0.22] as const;

/**
 * The alpenglow behind a screen's header: a warm sunrise glow over three
 * ridgelines in the accent's colors, fading into the page. Decorative.
 *
 * With `scrollY` (the page's scroll offset) it follows the page: pull down and
 * it stretches to fill the gap while the ridges spread apart; scroll up and
 * the far ridges drift slower than the near ones. Place it as the first child
 * of the scrolled content, at the top.
 */
export function Alpenglow({
  seed,
  width,
  height,
  scrollY,
  top = 0,
  fixed = false,
}: {
  seed: string;
  width: number;
  height: number;
  scrollY?: SharedValue<number>;
  /** Offset from the top of the content (e.g. minus the safe-area padding). */
  top?: number;
  /** Placed behind the scroller rather than inside its content. */
  fixed?: boolean;
}) {
  const c = useColors();
  const gid = useId().replace(/:/g, '');
  const ridges = useMemo(() => {
    const rng = rngFor(seed, 'alpenglow');
    return [
      ridge(rng, width, height, height * 0.62, height * 0.32, 4),
      ridge(rng, width, height, height * 0.78, height * 0.26, 5),
      ridge(rng, width, height, height * 0.93, height * 0.2, 6),
    ];
  }, [height, seed, width]);
  const fills = [withAlpha(c.climb, 0.14), withAlpha(c.climb, 0.22), withAlpha(c.accent, 0.3)];

  const frame = useAnimatedStyle(() => {
    const y = scrollY ? scrollY.value : 0;
    if (y < 0) {
      // Pulled down: pin the top to the screen and stretch to fill.
      return { transform: [{ translateY: fixed ? 0 : y }, { scaleY: (height - y) / height }] };
    }
    // Scrolled up: follow the page at about two thirds its speed.
    return { transform: [{ translateY: fixed ? -y * 0.65 : y * 0.35 }, { scaleY: 1 }] };
  });
  const layer0 = useAnimatedStyle(() => layerShift(scrollY?.value ?? 0, 0));
  const layer1 = useAnimatedStyle(() => layerShift(scrollY?.value ?? 0, 1));
  const layer2 = useAnimatedStyle(() => layerShift(scrollY?.value ?? 0, 2));
  const layers = [layer0, layer1, layer2];

  return (
    <View aria-hidden pointerEvents="none" style={{ position: 'absolute', top, left: 0, right: 0, height }}>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: 'top' }, frame]}>
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id={`sky-${gid}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.climb} stopOpacity={0.26} />
              <Stop offset="0.7" stopColor={c.fine} stopOpacity={0.08} />
              <Stop offset="1" stopColor={c.bg} stopOpacity={0} />
            </LinearGradient>
            <RadialGradient id={`sun-${gid}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={c.fine} stopOpacity={0.45} />
              <Stop offset="1" stopColor={c.fine} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Path d={`M0 0 H${width} V${height} H0 Z`} fill={`url(#sky-${gid})`} />
          <Circle cx={width * 0.72} cy={height * 0.42} r={height * 0.36} fill={`url(#sun-${gid})`} />
        </Svg>
        {ridges.map((d, i) => (
          <Animated.View key={i} style={[StyleSheet.absoluteFill, layers[i]]}>
            <Svg width={width} height={height}>
              <Path d={d} fill={fills[i]} />
            </Svg>
          </Animated.View>
        ))}
        {/* Fades the near ridge into the page so cards sit on solid ground. */}
        <Svg width={width} height={height * 0.35} style={{ position: 'absolute', left: 0, bottom: -1 }}>
          <Defs>
            <LinearGradient id={`fade-${gid}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.bg} stopOpacity={0} />
              <Stop offset="1" stopColor={c.bg} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Path d={`M0 0 H${width} V${height * 0.35} H0 Z`} fill={`url(#fade-${gid})`} />
        </Svg>
      </Animated.View>
    </View>
  );
}

function layerShift(y: number, i: 0 | 1 | 2) {
  'worklet';
  // Pulled down: nearer ridges drop further, so the range opens up.
  if (y < 0) return { transform: [{ translateY: -y * PULL[i] * 0.35 }] };
  // Scrolled up: far ridges hang back.
  return { transform: [{ translateY: y * DRIFT[i] * 0.25 }] };
}
