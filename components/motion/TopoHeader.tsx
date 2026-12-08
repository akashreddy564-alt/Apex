import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { ContourTexture } from './ContourTexture';

/**
 * The topographic rings behind a screen's header, following the page: pull
 * down past the top and they grow from the top edge to fill the gap; scroll
 * up and they drift away a little slower than the content. Decorative.
 */
export function TopoHeader({
  seed,
  width,
  height,
  color,
  opacity = 0.6,
  scrollY,
  top = 0,
  fixed = false,
}: {
  seed: string;
  width: number;
  height: number;
  color?: string;
  opacity?: number;
  /** The page's scroll offset. */
  scrollY?: SharedValue<number>;
  /** Offset from the top of the content (e.g. minus the safe-area padding). */
  top?: number;
  /** Placed behind the scroller rather than inside its content. */
  fixed?: boolean;
}) {
  const frame = useAnimatedStyle(() => {
    const y = scrollY ? scrollY.value : 0;
    if (y < 0) {
      // Pulled down: pin to the top of the screen and grow to fill.
      const scale = (height - y) / height;
      return { transform: [{ translateY: fixed ? 0 : y }, { scale }] };
    }
    // Scrolled up: follow the page at about two thirds its speed.
    return { transform: [{ translateY: fixed ? -y * 0.65 : y * 0.35 }, { scale: 1 }] };
  });
  return (
    <View aria-hidden pointerEvents="none" style={{ position: 'absolute', top, left: 0, right: 0, height }}>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: 'top' }, frame]}>
        <ContourTexture seed={seed} width={width} height={height} opacity={opacity} color={color} />
      </Animated.View>
    </View>
  );
}
