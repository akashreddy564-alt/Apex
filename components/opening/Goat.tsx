import { useEffect } from 'react';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

/** Apex's mascot: a young mountain goat with a trail scarf. Drawn on a 200×200 box. */
const FUR = '#FBF7F0';
const FUR_SHADE = '#EADFCF';
const HORN = '#6A564A';
const HORN_RIDGE = '#53423A';
const EAR_INNER = '#F1C3B5';
const EYE = '#2A211D';
const NOSE = '#4B3933';
const SCARF = '#C8552E';
const SCARF_SHADE = '#A8431F';
const SCARF_LIGHT = '#E07A50';

function Eye({ cx, blink }: { cx: number; blink: SharedValue<number> }) {
  const lid = useAnimatedProps(() => ({ ry: 7.5 * blink.value }));
  return (
    <G>
      <AnimatedEllipse cx={cx} cy={92} rx={6.5} animatedProps={lid} fill={EYE} />
      <Circle cx={cx + 2.2} cy={89} r={2.1} fill="#FFFFFF" />
    </G>
  );
}

/**
 * The goat, standing on whatever is drawn in front of it. `play` starts the
 * entrance: it climbs up into view, waves, and blinks now and then.
 */
export function Goat({ size = 200, play = true }: { size?: number; play?: boolean }) {
  const reduceMotion = useReducedMotion();
  const rise = useSharedValue(reduceMotion ? 0 : 70);
  const wave = useSharedValue(0);
  const blink = useSharedValue(1);

  useEffect(() => {
    if (!play || reduceMotion) {
      rise.value = 0;
      return;
    }
    rise.value = withDelay(350, withSpring(0, { damping: 13, stiffness: 120, mass: 0.9 }));
    wave.value = withDelay(
      1100,
      withSequence(
        withTiming(1, { duration: 180 }),
        withRepeat(withSequence(withTiming(-1, { duration: 200 }), withTiming(1, { duration: 200 })), 2, false),
        withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) }),
      ),
    );
    blink.value = withDelay(
      1800,
      withRepeat(withSequence(withTiming(1, { duration: 2600 }), withTiming(0.1, { duration: 70 }), withTiming(1, { duration: 90 })), -1, false),
    );
  }, [blink, play, reduceMotion, rise, wave]);

  const body = useAnimatedStyle(() => ({ transform: [{ translateY: (rise.value / 200) * size }] }));
  const arm = useAnimatedStyle(() => ({ transform: [{ rotate: `${wave.value * 16}deg` }] }));
  const s = size / 200;

  return (
    <Animated.View style={[{ width: size, height: size }, body]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* Waving foreleg, behind the body so its shoulder tucks in. Pivots at the shoulder. */}
      <Animated.View style={[{ position: 'absolute', left: 128 * s, top: 118 * s, width: 60 * s, height: 70 * s, transformOrigin: '10% 85%' }, arm]}>
        <Svg width={60 * s} height={70 * s} viewBox="0 0 60 70">
          {/* A tapered leg: thick at the shoulder, slimmer at the hoof. */}
          <Path d="M-2 70 C0 52 14 32 26 20 L44 26 C34 40 24 56 20 72Z" fill={FUR_SHADE} />
          <Path d="M0 70 C2 53 15 34 27 23 L41 28 C32 41 23 56 18 71Z" fill={FUR} />
          {/* Cloven hoof */}
          <Path d="M25 20 C27 9 41 6 46 14 C48 19 45 24 41 25 L30 27 C26 26 24 23 25 20Z" fill={HORN} />
          <Path d="M36 9 L37 25" stroke={FUR} strokeWidth={1.4} opacity={0.6} />
        </Svg>
      </Animated.View>
      <Svg width={size} height={size} viewBox="0 0 200 200">
        {/* Body and chest, with shoulders broad enough to wave from. */}
        <Path d="M42 200 C42 168 60 148 100 146 C140 148 158 168 158 200Z" fill={FUR} />
        <Path d="M76 200 C78 176 88 162 100 158 C112 162 122 176 124 200Z" fill={FUR_SHADE} opacity={0.5} />
        {/* Back of the scarf, going round behind the neck. */}
        <Path d="M70 128 C84 120 116 120 130 128 L132 140 C116 132 84 132 68 140Z" fill={SCARF_SHADE} />
        {/* Neck */}
        <Path d="M82 118 C82 132 80 142 76 154 L124 154 C120 142 118 132 118 118Z" fill={FUR} />
        {/* Horns, swept back */}
        <Path d="M78 62 C70 40 76 22 92 16 C84 30 84 44 90 58Z" fill={HORN} />
        <Path d="M122 62 C130 40 124 22 108 16 C116 30 116 44 110 58Z" fill={HORN} />
        <Path d="M80 50 L88 47 M78 40 L86 38 M81 30 L88 30" stroke={HORN_RIDGE} strokeWidth={1.6} strokeLinecap="round" />
        <Path d="M120 50 L112 47 M122 40 L114 38 M119 30 L112 30" stroke={HORN_RIDGE} strokeWidth={1.6} strokeLinecap="round" />
        {/* Ears */}
        <Path d="M64 84 C46 80 36 72 34 66 C46 64 60 70 70 78Z" fill={FUR} />
        <Path d="M61 80 C50 77 43 72 41 69 C49 69 58 72 65 77Z" fill={EAR_INNER} />
        <Path d="M136 84 C154 80 164 72 166 66 C154 64 140 70 130 78Z" fill={FUR} />
        <Path d="M139 80 C150 77 157 72 159 69 C151 69 142 72 135 77Z" fill={EAR_INNER} />
        {/* Head */}
        <Path d="M100 56 C126 56 140 74 138 96 C136 116 124 132 100 134 C76 132 64 116 62 96 C60 74 74 56 100 56Z" fill={FUR} />
        <Path d="M100 56 C126 56 140 74 138 96 C137 104 134 111 130 117 C132 92 120 68 100 66 C80 68 68 92 70 117 C66 111 63 104 62 96 C60 74 74 56 100 56Z" fill={FUR_SHADE} opacity={0.35} />
        {/* Forelock tuft */}
        <Path d="M88 62 C92 52 100 50 106 54 C102 56 100 60 101 64 C97 60 93 60 88 62Z" fill={FUR_SHADE} />
        {/* Muzzle */}
        <Ellipse cx={100} cy={114} rx={21} ry={16} fill="#F3EADF" />
        <Path d="M93 108 C96 105 104 105 107 108 C105 112 95 112 93 108Z" fill={NOSE} />
        <Path d="M100 112 L100 117 M93 119 C96 122 104 122 107 119" stroke={NOSE} strokeWidth={2} strokeLinecap="round" fill="none" />
        {/* Cheeks */}
        <Ellipse cx={76} cy={108} rx={7} ry={4.5} fill="#F2A99A" opacity={0.55} />
        <Ellipse cx={124} cy={108} rx={7} ry={4.5} fill="#F2A99A" opacity={0.55} />
        {/* Brows */}
        <Path d="M80 80 C84 77 89 77 92 79" stroke={HORN} strokeWidth={2.2} strokeLinecap="round" fill="none" />
        <Path d="M120 80 C116 77 111 77 108 79" stroke={HORN} strokeWidth={2.2} strokeLinecap="round" fill="none" />
        <Eye cx={86} blink={blink} />
        <Eye cx={114} blink={blink} />
        {/* Front of the scarf, wrapped snug under the chin and dipping with the neck. */}
        <Path d="M66 134 C80 148 120 148 134 134 L136 150 C120 166 80 166 64 150Z" fill={SCARF} />
        <Path d="M66 134 C80 148 120 148 134 134 L134.6 139 C120 153 80 153 65.4 139Z" fill={SCARF_SHADE} opacity={0.7} />
        <Path d="M72 151 C86 160 114 160 128 151" stroke={SCARF_LIGHT} strokeWidth={1.6} strokeLinecap="round" fill="none" opacity={0.8} />
        {/* Little beard, over the scarf */}
        <Path d="M95 132 C95 142 98 150 100 156 C102 150 105 142 105 132Z" fill={FUR_SHADE} />
        {/* Knot on the side, two tails hanging over the shoulder */}
        <Path d="M76 156 L62 192 L72 190 L76 196 L84 158Z" fill={SCARF_SHADE} />
        <Path d="M72 154 L52 184 L62 186 L64 193 L82 158Z" fill={SCARF} />
        <Path d="M54 184 L52 189 M58 185 L56 190 M62 186 L61 191" stroke={SCARF} strokeWidth={1.6} strokeLinecap="round" />
        <Ellipse cx={77} cy={153} rx={8} ry={7} fill={SCARF_SHADE} />
        <Ellipse cx={76} cy={151.5} rx={5} ry={4} fill={SCARF} />
      </Svg>
    </Animated.View>
  );
}
