import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useIsFocused, useRouter } from 'expo-router';
import { Gift } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { GrowBar, PressScale, haptics } from '@/components/motion';
import { Glass } from '@/components/motion/Glass';
import { shareInvite } from '@/components/social/shareInvite';
import { useColors, useResolvedAppearance } from '@/hooks/useColors';
import { useInviteProgress, useInviteToken } from '@/hooks/useInviteProgress';
import { inviteBarState } from '@/lib/invites';
import type { Profile } from '@/lib/profile';
import { withAlpha } from '@/theme/color';
import { fonts } from '@/theme/tokens';

const liquid = Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();

/** Ice, lilac, mint and dawn: the colors in fresh snow at first light. */
const ICE = ['#CFE6F4', '#DCD4F6', '#D2EFE2', '#F5DFCF', '#CFE6F4'];

/**
 * A slow iridescent wash behind the glass: a wide gradient drifting
 * sideways, so the frost catches a different color every few seconds.
 */
function Sheen({ width, height, run, dark }: { width: number; height: number; run: boolean; dark: boolean }) {
  const x = useSharedValue(0);
  useEffect(() => {
    if (!run) {
      cancelAnimation(x);
      return;
    }
    x.value = withRepeat(withTiming(1, { duration: 16000, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(x);
  }, [run, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: -x.value * width * 2 }] }));
  if (width === 0) return null;
  const alpha = dark ? 0.2 : 0.75;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, width: width * 3, height }, style]}>
      <Svg width={width * 3} height={height}>
        <Defs>
          <LinearGradient id="ice" x1="0" y1="0" x2="1" y2="0.35">
            {ICE.map((color, i) => (
              <Stop key={i} offset={i / (ICE.length - 1)} stopColor={color} stopOpacity={alpha} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width * 3} height={height} fill="url(#ice)" />
      </Svg>
    </Animated.View>
  );
}

interface FlakeSpec {
  x: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  alpha: number;
}

/** A dozen flakes, placed the same way every time so it doesn't reshuffle on rerender. */
function flakes(width: number): FlakeSpec[] {
  const out: FlakeSpec[] = [];
  for (let i = 0; i < 12; i += 1) {
    const r = (n: number) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
    out.push({
      x: r(1) * width,
      size: 1.6 + r(2) * 2.2,
      duration: 7000 + r(3) * 6000,
      delay: r(4) * 7000,
      drift: 3 + r(5) * 6,
      alpha: 0.45 + r(6) * 0.45,
    });
  }
  return out;
}

function Flake({ spec, height, run, color }: { spec: FlakeSpec; height: number; run: boolean; color: string }) {
  const p = useSharedValue(Math.random());
  useEffect(() => {
    if (!run) {
      cancelAnimation(p);
      return;
    }
    p.value = 0;
    p.value = withDelay(spec.delay, withRepeat(withTiming(1, { duration: spec.duration, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(p);
  }, [run, p, spec.delay, spec.duration]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.15, 0.8, 1], [0, spec.alpha, spec.alpha, 0]),
    transform: [
      { translateX: Math.sin(p.value * Math.PI * 2) * spec.drift },
      { translateY: -6 + p.value * (height + 12) },
    ],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          top: 0,
          left: spec.x,
          width: spec.size,
          height: spec.size,
          borderRadius: spec.size / 2,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

/** The frost itself: Liquid Glass on iOS 26, the sheets' blur everywhere else. */
function Frost({ dark }: { dark: boolean }) {
  const [reduceTransparency, setReduceTransparency] = useState(false);
  useEffect(() => {
    if (!liquid) return;
    void AccessibilityInfo.isReduceTransparencyEnabled().then(setReduceTransparency);
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduceTransparency);
    return () => sub.remove();
  }, []);
  if (liquid && !reduceTransparency) {
    return <GlassView glassEffectStyle="regular" colorScheme={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />;
  }
  return <Glass intensity={30} wash={dark ? 0.55 : 0.35} style={StyleSheet.absoluteFill} />;
}

/**
 * Invite friends, on Social: a frosted glass bar with a slow iridescent
 * sheen and a little snow, and a segmented bar toward the next invite
 * reward. Tap it for the full invite screen; Invite opens the share sheet.
 * Never give it or a parent opacity 0: Liquid Glass stops drawing.
 */
export function InviteBar({ profile }: { profile: Profile }) {
  const c = useColors();
  const dark = useResolvedAppearance() === 'dark';
  const router = useRouter();
  const focused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const { progress } = useInviteProgress();
  const token = useInviteToken();
  const state = inviteBarState(progress);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const run = focused && !reduceMotion;
  const specs = useMemo(() => flakes(size.width), [size.width]);

  // Settles in from a little lower: a rise and a scale, never a fade (see above).
  const rise = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    rise.value = withSpring(1, { damping: 18, stiffness: 160 });
  }, [rise]);
  const enter = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - rise.value) * 14 }, { scale: 0.97 + rise.value * 0.03 }],
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - size.width) > 1 || Math.abs(height - size.height) > 1) setSize({ width, height });
  };

  const fill = state.done ? c.streak : c.climb;
  const track = withAlpha(c.fg, dark ? 0.12 : 0.09);
  const flake = dark ? '#FFFFFF' : '#8FA9BC';

  return (
    <Animated.View style={[{ marginHorizontal: 16, marginTop: 18 }, enter]}>
      <PressScale
        to={0.985}
        accessibilityRole="button"
        accessibilityLabel={`${state.title}. ${state.detail}. Opens invites`}
        onPress={() => router.push('/add-friends')}
        onLayout={onLayout}
        style={{
          borderRadius: 24,
          overflow: 'hidden',
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: withAlpha('#FFFFFF', dark ? 0.14 : 0.7),
          backgroundColor: dark ? withAlpha(c.surface, 0.4) : withAlpha('#FFFFFF', 0.35),
        }}
      >
        <Sheen width={size.width} height={size.height} run={run} dark={dark} />
        <Frost dark={dark} />
        {/* The bright top edge real glass has. */}
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 20, right: 20, height: 1, backgroundColor: withAlpha('#FFFFFF', dark ? 0.18 : 0.9) }}
        />
        {size.width > 0 && run ? specs.map((spec, i) => <Flake key={i} spec={spec} height={size.height} run={run} color={flake} />) : null}

        <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 15 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: withAlpha(fill, dark ? 0.2 : 0.14),
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: withAlpha(fill, 0.35),
              }}
            >
              <Gift size={18} strokeWidth={1.9} color={fill} />
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>
                {state.title}
              </Text>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>
                {state.detail}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Share your invite link"
              hitSlop={8}
              onPress={() => {
                haptics.select();
                shareInvite(profile, token);
              }}
              style={({ pressed }) => ({
                height: 34,
                paddingHorizontal: 16,
                borderRadius: 17,
                justifyContent: 'center',
                backgroundColor: c.fg,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Text style={{ color: c.bg, fontFamily: fonts.uiSemibold, fontSize: 14 }}>Invite</Text>
            </Pressable>
          </View>

          {/* One segment per friend the next reward needs. */}
          <View style={{ flexDirection: 'row', gap: 4, marginTop: 13 }}>
            {Array.from({ length: state.segments }, (_, i) => {
              const lit = i < state.filled;
              const waiting = !lit && i < state.filled + state.pending;
              return (
                <View key={i} style={{ flex: 1 }}>
                  <GrowBar
                    fraction={lit || waiting ? 1 : 0}
                    color={lit ? fill : withAlpha(fill, 0.35)}
                    track={track}
                    index={i}
                    height={5}
                  />
                </View>
              );
            })}
          </View>
        </View>
      </PressScale>
    </Animated.View>
  );
}
