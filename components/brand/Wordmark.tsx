import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The app icon's ridge and the green peak behind it, on its 1024 box (assets/images/icon.png). */
const RIDGE = 'M210 690 L403 370 L605 690 L722 480 L812 690';
const RIDGE_LENGTH = 1222;
const SAGE = 'M572 598 L610 500 L648 570';
const SAGE_LENGTH = 186;
const GREEN = '#7FAE8C';

/**
 * The app icon's ridge line on its own, in the trail brown, with the green
 * peak behind it. With `draw`, the ridge traces itself in once, then the
 * green peak.
 */
export function AppMark({ size = 30, draw = false }: { size?: number; draw?: boolean }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const animate = draw && !reduce;
  const ridge = useSharedValue(animate ? 0 : 1);
  const sage = useSharedValue(animate ? 0 : 1);

  useEffect(() => {
    if (!animate) return;
    ridge.value = withDelay(120, withTiming(1, { duration: 750, easing: Easing.inOut(Easing.cubic) }));
    sage.value = withDelay(760, withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }));
  }, [animate, ridge, sage]);

  const ridgeProps = useAnimatedProps(() => ({ strokeDashoffset: RIDGE_LENGTH * (1 - ridge.value) }));
  const sageProps = useAnimatedProps(() => ({ strokeDashoffset: SAGE_LENGTH * (1 - sage.value) }));

  // The ridge's own box (with room for the round caps), not the icon's square.
  return (
    <Svg width={size} height={size * 0.58} viewBox="176 336 670 388">
      <AnimatedPath
        d={SAGE}
        stroke={GREEN}
        strokeWidth={56}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        strokeDasharray={SAGE_LENGTH}
        animatedProps={sageProps}
      />
      <AnimatedPath
        d={RIDGE}
        stroke={c.climb}
        strokeWidth={66}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        strokeDasharray={RIDGE_LENGTH}
        animatedProps={ridgeProps}
      />
    </Svg>
  );
}

/**
 * "Apex" beside the app icon's ridge. On first show the ridge draws itself
 * in and the name settles in. Still under reduced motion.
 */
export function Wordmark({ size = 24 }: { size?: number }) {
  const c = useColors();
  const reduce = useReducedMotion();
  const name = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce) return;
    name.value = withDelay(220, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));
  }, [reduce, name]);

  const word = useAnimatedStyle(() => ({ opacity: name.value, transform: [{ translateX: (1 - name.value) * -6 }] }));

  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Apex" style={{ flexDirection: 'row', alignItems: 'center', gap: Math.round(size * 0.32) }}>
      <AppMark size={Math.round(size * 1.4)} draw />
      <Animated.View style={word}>
        <Text maxFontSizeMultiplier={1.2} style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: size, letterSpacing: -0.5 }}>
          Apex
        </Text>
      </Animated.View>
    </View>
  );
}
