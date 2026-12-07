import { Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { PrimaryButton } from '@/components/social/Buttons';
import { useColors } from '@/hooks/useColors';
import { displayXL, fonts, tabletColumn } from '@/theme/tokens';

import { Goat } from './Goat';

/** Sunset colors, the same in light and dark: it's a painting, not chrome. */
const SKY_TOP = '#E9845A';
const SKY_MID = '#F4B07A';
const SKY_LOW = '#FAD9AA';
const SUN = '#FFF1D2';
const FAR = '#D8977A';
const MID = '#B66A47';
const NEAR = '#94552A';
const SNOW = '#FBF4EA';

/**
 * The very first screen: a sunset range, Apex's goat climbing up over the
 * summit to wave hello, and one line on what Apex does. Then the questions.
 */
export function Welcome({ onStart }: { onStart: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const sceneH = Math.round(Math.min(height * 0.6, width * 1.25));
  const goat = Math.round(Math.min(width * 0.56, 230));
  // The near summit's tip, where the goat stands.
  const peakX = width * 0.5;
  const peakY = sceneH * 0.6;
  const W = width;
  const H = sceneH;
  const fade = (delay: number) => (reduceMotion ? undefined : FadeInDown.delay(delay).duration(420).easing(Easing.out(Easing.cubic)));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ height: H }}>
        <Svg width={W} height={H} style={{ position: 'absolute' }}>
          <Defs>
            <LinearGradient id="welcome-sky" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={SKY_TOP} />
              <Stop offset="0.55" stopColor={SKY_MID} />
              <Stop offset="1" stopColor={SKY_LOW} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={W} height={H} fill="url(#welcome-sky)" />
          <Circle cx={W * 0.84} cy={H * 0.26} r={W * 0.12} fill={SUN} opacity={0.9} />
          <Path d={`M0 ${H * 0.62} L${W * 0.16} ${H * 0.46} L${W * 0.3} ${H * 0.56} L${W * 0.86} ${H * 0.4} L${W} ${H * 0.5} L${W} ${H} L0 ${H}Z`} fill={FAR} />
          <Path d={`M0 ${H * 0.74} L${W * 0.22} ${H * 0.62} L${W * 0.36} ${H * 0.7} L${W * 0.72} ${H * 0.6} L${W} ${H * 0.72} L${W} ${H} L0 ${H}Z`} fill={MID} />
        </Svg>
        <Svg width={W} height={H} style={{ position: 'absolute' }} pointerEvents="none">
          <Path d={`M0 ${H} L0 ${H * 0.9} L${peakX - W * 0.34} ${H * 0.74} L${peakX} ${peakY} L${peakX + W * 0.38} ${H * 0.8} L${W} ${H * 0.86} L${W} ${H}Z`} fill={NEAR} />
          <Path d={`M${peakX - W * 0.1} ${peakY + H * 0.055} L${peakX} ${peakY} L${peakX + W * 0.11} ${peakY + H * 0.06} L${peakX + W * 0.05} ${peakY + H * 0.045} L${peakX} ${peakY + H * 0.07} L${peakX - W * 0.045} ${peakY + H * 0.045}Z`} fill={SNOW} />
          {/* Fades the range into the page. */}
          <Defs>
            <LinearGradient id="welcome-fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.bg} stopOpacity={0} />
              <Stop offset="1" stopColor={c.bg} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={H * 0.86} width={W} height={H * 0.14 + 1} fill="url(#welcome-fade)" />
        </Svg>
        {/* The goat on the summit, then the summit rock in front of it, so it climbs up from behind the rock. */}
        <View pointerEvents="none" style={{ position: 'absolute', left: peakX - goat / 2, top: peakY - goat * 0.72 }}>
          <Goat size={goat} />
        </View>
        <Svg width={W} height={H} style={{ position: 'absolute' }} pointerEvents="none">
          {/* The near summit: a broad rounded top in front of the goat, sloping out into the range. */}
          <Path
            d={`M0 ${H} L0 ${peakY + goat * 0.62} C${W * 0.14} ${peakY + goat * 0.5} ${peakX - goat * 0.42} ${peakY + goat * 0.14} ${peakX} ${peakY + goat * 0.1} C${peakX + goat * 0.42} ${peakY + goat * 0.14} ${W * 0.86} ${peakY + goat * 0.52} ${W} ${peakY + goat * 0.66} L${W} ${H}Z`}
            fill={NEAR}
          />
          <Path
            d={`M${peakX - goat * 0.34} ${peakY + goat * 0.16} C${peakX - goat * 0.2} ${peakY + goat * 0.1} ${peakX + goat * 0.2} ${peakY + goat * 0.1} ${peakX + goat * 0.36} ${peakY + goat * 0.17} L${peakX + goat * 0.24} ${peakY + goat * 0.2} L${peakX + goat * 0.12} ${peakY + goat * 0.16} L${peakX} ${peakY + goat * 0.21} L${peakX - goat * 0.12} ${peakY + goat * 0.15} L${peakX - goat * 0.22} ${peakY + goat * 0.2}Z`}
            fill={SNOW}
          />
          <Rect x={0} y={H * 0.86} width={W} height={H * 0.14 + 1} fill="url(#welcome-fade)" />
        </Svg>
        {/* Speech bubble, once the goat is up: beside its face on the side away from the sun, the tail pointing at its mouth. */}
        <Animated.View
          entering={reduceMotion ? FadeIn.duration(1) : FadeIn.delay(1300).duration(300)}
          style={{
            position: 'absolute',
            top: peakY - goat * 0.34,
            // Kept on screen: on narrow phones the line wraps rather than running off the edge.
            left: 10,
            right: W - (peakX - goat * 0.33),
            flexDirection: 'row',
            justifyContent: 'flex-end',
            alignItems: 'center',
          }}
        >
          <View style={{ flexShrink: 1, backgroundColor: '#FFFFFF', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 }}>
            <Text style={{ color: '#1C211E', fontFamily: fonts.uiSemibold, fontSize: 14 }}>Hey, trail friend!</Text>
          </View>
          <View style={{ width: 12, height: 12, backgroundColor: '#FFFFFF', transform: [{ rotate: '45deg' }], marginLeft: -7 }} />
        </Animated.View>
      </View>

      <View style={[tabletColumn, { flex: 1, paddingHorizontal: 24, paddingBottom: insets.bottom + 16, justifyContent: 'space-between' }]}>
        <View>
          <Animated.Text entering={fade(500)} style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.4 }}>
            WELCOME TO APEX
          </Animated.Text>
          <Animated.Text
            entering={fade(620)}
            accessibilityRole="header"
            maxFontSizeMultiplier={1.3}
            style={{ ...displayXL, lineHeight: undefined, color: c.fg, marginTop: 8 }}
          >
            Every trail, tracked and ranked.
          </Animated.Text>
          <Animated.Text entering={fade(740)} maxFontSizeMultiplier={1.8} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 16, lineHeight: 22, marginTop: 10 }}>
            Record your hikes, rank them against each other, and see where the people you follow have been.
          </Animated.Text>
        </View>
        <Animated.View entering={fade(860)}>
          <PrimaryButton label="Let’s go" onPress={onStart} />
        </Animated.View>
      </View>
    </View>
  );
}
