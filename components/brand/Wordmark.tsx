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
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The app icon's ridge and the green peak behind it, on its 1024 box (assets/images/icon.png). */
const RIDGE = 'M210 690 L403 370 L605 690 L722 480 L812 690';
const RIDGE_LENGTH = 1222;
const SAGE = 'M572 598 L610 500 L648 570';
const SAGE_LENGTH = 186;
const SKY = ['#2D2F45', '#C77B5E', '#E5B98A'] as const;
const CREAM = '#FDF6EA';
const GREEN = '#9DC7A8';

/**
 * The app icon in small: alpenglow tile, cream ridge, green peak. With `draw`,
 * the ridge traces itself in once, then the green peak. Same colors in light
 * and dark, like the icon on the home screen.
 */
export function AppMark({ size = 30, draw = false }: { size?: number; draw?: boolean }) {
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

  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024">
      <Defs>
        <LinearGradient id="apex-mark-sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={SKY[0]} />
          <Stop offset="0.6" stopColor={SKY[1]} />
          <Stop offset="1" stopColor={SKY[2]} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={1024} height={1024} rx={230} fill="url(#apex-mark-sky)" />
      <AnimatedPath
        d={SAGE}
        stroke={GREEN}
        strokeWidth={60}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        strokeDasharray={SAGE_LENGTH}
        animatedProps={sageProps}
      />
      <AnimatedPath
        d={RIDGE}
        stroke={CREAM}
        strokeWidth={64}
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
 * "Apex" beside the app icon. On first show the ridge draws itself across the
 * tile and the name settles in. Still under reduced motion.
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
      <AppMark size={Math.round(size * 1.2)} draw />
      <Animated.View style={word}>
        <Text maxFontSizeMultiplier={1.2} style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: size, letterSpacing: -0.5 }}>
          Apex
        </Text>
      </Animated.View>
    </View>
  );
}
