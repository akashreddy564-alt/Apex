import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

/** The site's mark: two peaks, the tall one snowcapped (site/public/favicon.svg). */
const PEAKS = 'M0.45 13.01 4.76 1.79 8 7.62 11.24 4.38 15.55 13.01Z M4.76 1.79 5.84 4.16 4.76 5.03 3.69 4.16Z';

/**
 * "Apex" with the mountain mark, as on hikeapex.com. On first show the peaks
 * rise over their baseline like a range coming over the horizon, then the
 * name settles in beside them. Still under reduced motion.
 */
export function Wordmark({ size = 22 }: { size?: number }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const mark = Math.round(size * 1.1);
  const rise = useSharedValue(reduce ? 1 : 0);
  const name = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce) return;
    rise.value = withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic) });
    name.value = withDelay(140, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
  }, [reduce, rise, name]);

  const peaks = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - rise.value) * mark * 0.85 }] }));
  const word = useAnimatedStyle(() => ({ opacity: name.value, transform: [{ translateX: (1 - name.value) * -6 }] }));

  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Apex" style={{ flexDirection: 'row', alignItems: 'center', gap: Math.round(size * 0.3) }}>
      {/* The mark rises inside a clipped box, so it comes up from its own baseline. */}
      <View style={{ width: mark, height: mark * 0.78, overflow: 'hidden', justifyContent: 'flex-end' }}>
        <Animated.View style={peaks}>
          <Svg width={mark} height={mark * 0.78} viewBox="0 1.6 16 11.5">
            <Path d={PEAKS} fill={c.climb} fillRule="evenodd" />
          </Svg>
        </Animated.View>
      </View>
      <Animated.View style={word}>
        <Text maxFontSizeMultiplier={1.2} style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: size, letterSpacing: -0.5 }}>
          Apex
        </Text>
      </Animated.View>
    </View>
  );
}
