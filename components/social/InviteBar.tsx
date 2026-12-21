import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useIsFocused, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { GrowBar, PressScale, haptics } from '@/components/motion';
import { Goat } from '@/components/opening/Goat';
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
          <LinearGradient id="invite-ice" x1="0" y1="0" x2="1" y2="0.35">
            {ICE.map((color, i) => (
              <Stop key={i} offset={i / (ICE.length - 1)} stopColor={color} stopOpacity={alpha} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width * 3} height={height} fill="url(#invite-ice)" />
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
      duration: 3200 + r(3) * 2200,
      delay: 300 + r(4) * 2400,
      drift: 3 + r(5) * 6,
      alpha: 0.45 + r(6) * 0.45,
    });
  }
  return out;
}

/** One flake, falling once: a short flurry when the bar arrives, then the glass is still. */
function Flake({ spec, height, color }: { spec: FlakeSpec; height: number; color: string }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(spec.delay, withTiming(1, { duration: spec.duration, easing: Easing.linear }));
    return () => cancelAnimation(p);
  }, [p, spec.delay, spec.duration]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.01, 0.15, 0.8, 1], [0, 0, spec.alpha, spec.alpha, 0]),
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

/** Light catching the glass: a soft diagonal band that crosses it every few seconds. */
function Glint({ width, height, run, dark }: { width: number; height: number; run: boolean; dark: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!run) {
      cancelAnimation(t);
      t.value = 0;
      return;
    }
    t.value = withRepeat(
      withSequence(withDelay(1600, withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.cubic) })), withDelay(5200, withTiming(0, { duration: 0 }))),
      -1,
      false,
    );
    return () => cancelAnimation(t);
  }, [run, t]);
  const band = 90;
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: -band * 2 + t.value * (width + band * 3) }, { rotate: '18deg' }] }));
  if (width === 0) return null;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -height, left: 0, width: band, height: height * 3 }, style]}>
      <Svg width={band} height={height * 3}>
        <Defs>
          <LinearGradient id="invite-glint" x1="0" y1="0" x2="1" y2="0">
            <Stop offset={0} stopColor="#FFFFFF" stopOpacity={0} />
            <Stop offset={0.5} stopColor="#FFFFFF" stopOpacity={dark ? 0.12 : 0.55} />
            <Stop offset={1} stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={band} height={height * 3} fill="url(#invite-glint)" />
      </Svg>
    </Animated.View>
  );
}

/**
 * What makes it read as glass and not a tinted card: a bright rim that's
 * strongest at the top left and fades round the sides, and a highlight
 * across the upper half like light on a curved pane.
 */
function Rim({ width, height, dark }: { width: number; height: number; dark: boolean }) {
  if (width === 0) return null;
  return (
    <Svg pointerEvents="none" width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="invite-rim" x1="0" y1="0" x2="0.6" y2="1">
          <Stop offset={0} stopColor="#FFFFFF" stopOpacity={dark ? 0.5 : 1} />
          <Stop offset={0.45} stopColor="#FFFFFF" stopOpacity={dark ? 0.06 : 0.25} />
          <Stop offset={1} stopColor="#FFFFFF" stopOpacity={dark ? 0.22 : 0.7} />
        </LinearGradient>
        <LinearGradient id="invite-top" x1="0" y1="0" x2="0" y2="1">
          <Stop offset={0} stopColor="#FFFFFF" stopOpacity={dark ? 0.1 : 0.5} />
          <Stop offset={0.5} stopColor="#FFFFFF" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} rx={24} fill="url(#invite-top)" />
      <Rect x={0.75} y={0.75} width={width - 1.5} height={height - 1.5} rx={23.25} fill="none" stroke="url(#invite-rim)" strokeWidth={1.5} />
    </Svg>
  );
}

/** The goat looking out of a round window of sky: the app's own mark, not a stock gift box. */
function GoatBadge({ dark }: { dark: boolean }) {
  const d = 42;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: d, height: d, borderRadius: d / 2, overflow: 'hidden' }}
    >
      <Svg width={d} height={d} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="invite-sky" x1="0" y1="0" x2="0.4" y2="1">
            <Stop offset={0} stopColor={dark ? '#3B4A63' : '#A9CBE6'} />
            <Stop offset={1} stopColor={dark ? '#4A3F63' : '#CBBDF0'} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={d} height={d} fill="url(#invite-sky)" />
      </Svg>
      <View style={{ position: 'absolute', left: -9, top: 1 }}>
        <Goat size={60} play={false} />
      </View>
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius: d / 2, borderWidth: 1, borderColor: withAlpha('#FFFFFF', dark ? 0.25 : 0.8) }]}
      />
    </View>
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
  return <Glass intensity={30} wash={dark ? 0.4 : 0.18} style={StyleSheet.absoluteFill} />;
}

/**
 * Invite friends, on Social: a frosted glass bar with a slow iridescent
 * sheen, a glint now and then, a flurry of snow when it arrives, and a segmented bar toward the next invite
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
  // The flurry plays once per visit to the tab, not on every rerender.
  const [flurry, setFlurry] = useState(0);
  useEffect(() => {
    if (focused) setFlurry((n) => n + 1);
  }, [focused]);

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
    <Animated.View
      style={[
        {
          marginHorizontal: 16,
          marginTop: 18,
          borderRadius: 24,
          // Lifts the pane off the page, tinted like the sky in it rather than grey.
          boxShadow: dark ? '0 10px 28px -10px rgba(0,0,0,0.6)' : '0 12px 28px -12px rgba(74,96,140,0.35)',
        },
        enter,
      ]}
    >
      <PressScale
        to={0.985}
        accessibilityRole="button"
        accessibilityLabel={`${state.title}. ${state.detail}. Opens invites`}
        onPress={() => router.push('/add-friends')}
        onLayout={onLayout}
        style={{
          borderRadius: 24,
          overflow: 'hidden',
          backgroundColor: dark ? withAlpha(c.surface, 0.4) : withAlpha('#FFFFFF', 0.3),
        }}
      >
        <Sheen width={size.width} height={size.height} run={run} dark={dark} />
        <Frost dark={dark} />
        <Glint width={size.width} height={size.height} run={run} dark={dark} />
        <Rim width={size.width} height={size.height} dark={dark} />
        {size.width > 0 && run ? specs.map((spec, i) => <Flake key={`${flurry}-${i}`} spec={spec} height={size.height} color={flake} />) : null}

        <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 15 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <GoatBadge dark={dark} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15, lineHeight: 19 }}>
                {state.title}
              </Text>
              <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, lineHeight: 17, marginTop: 2 }}>
                {state.detail}
              </Text>
            </View>
            {/* PressScale, not a bare Pressable: NativeWind's wrapper drops a Pressable's style on device, so the pill drew blank. */}
            <PressScale
              to={0.96}
              haptic={false}
              accessibilityRole="button"
              accessibilityLabel="Share your invite link"
              hitSlop={8}
              onPress={() => {
                haptics.select();
                shareInvite(profile, token);
              }}
              style={{
                height: 34,
                paddingHorizontal: 16,
                borderRadius: 17,
                justifyContent: 'center',
                backgroundColor: c.fg,
              }}
            >
              <Text maxFontSizeMultiplier={1.3} style={{ color: c.bg, fontFamily: fonts.uiSemibold, fontSize: 14 }}>
                Invite
              </Text>
            </PressScale>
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
