import AsyncStorage from '@react-native-async-storage/async-storage';
import { Goat } from '@/components/opening/Goat';
import { useEffect, useState } from 'react';
import { Modal, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  ZoomOut,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { haptics, PressScale } from '@/components/motion';
import { useAuth } from '@/hooks/useAuth';
import { useColors } from '@/hooks/useColors';
import { useFirstAscent } from '@/hooks/useFirstAscent';
import { formatAscentNo } from '@/lib/firstAscent';
import { withAlpha } from '@/theme/color';
import { fonts, numericStyle } from '@/theme/tokens';

const seenKey = (uid: string) => `apex-first-ascent-reveal:${uid}`;
const SPARKS = 14;
const COUNT_MS = 900;

function Spark({ i, burst, color }: { i: number; burst: SharedValue<number>; color: string }) {
  const angle = (i / SPARKS) * Math.PI * 2;
  const reach = 120 + (i % 3) * 26;
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(burst.value, [0, 0.15, 1], [0, 1, 0]),
    transform: [
      { translateX: Math.cos(angle) * reach * burst.value },
      { translateY: Math.sin(angle) * reach * burst.value },
      { scale: interpolate(burst.value, [0, 1], [1.2, 0.4]) },
    ],
  }));
  return <Animated.View style={[{ position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: color }, style]} />;
}

/**
 * The one-time reveal for the first 100 hikers: the screen dims, a card flips
 * in, the number counts up to theirs, a shine crosses it and sparks burst.
 * "Wear it" sends them on with the tag beside their name. Shows once per
 * account on this phone; Reduce Motion gets the settled card.
 */
export function FirstAscentReveal({ blocked }: { blocked: boolean }) {
  const c = useColors();
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const { session, ready } = useAuth();
  const uid = ready ? (session?.user.id ?? null) : null;
  const n = useFirstAscent(uid);
  const [seen, setSeen] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(0);

  const flip = useSharedValue(0);
  const shine = useSharedValue(0);
  const burst = useSharedValue(0);

  useEffect(() => {
    if (!uid) return;
    let cancel = false;
    void AsyncStorage.getItem(seenKey(uid))
      .then((v) => !cancel && setSeen(v === '1'))
      .catch(() => !cancel && setSeen(true));
    return () => {
      cancel = true;
    };
  }, [uid]);

  useEffect(() => {
    if (!uid || n == null || seen !== false || blocked || open) return;
    const t = setTimeout(() => {
      // Seen once it starts, here and on disk, so closing it (or leaving halfway) never replays it.
      setSeen(true);
      setOpen(true);
      void AsyncStorage.setItem(seenKey(uid), '1').catch(() => undefined);
    }, 700);
    return () => clearTimeout(t);
  }, [blocked, n, open, seen, uid]);

  useEffect(() => {
    if (!open || n == null) return;
    if (reduceMotion) {
      flip.value = 1;
      setShown(n);
      haptics.success();
      return;
    }
    flip.value = withTiming(1, { duration: 650, easing: Easing.out(Easing.back(1.4)) });
    const start = Date.now() + 500;
    let last = 0;
    const tick = setInterval(() => {
      const t = Math.min(1, Math.max(0, (Date.now() - start) / COUNT_MS));
      // Ease out so it slows onto their number; a tick only when the digit moves.
      const next = Math.round(n * (1 - (1 - t) ** 3));
      if (next !== last && t < 1) haptics.select();
      last = next;
      setShown(next);
      if (t >= 1) {
        clearInterval(tick);
        haptics.success();
      }
    }, 60);
    shine.value = withDelay(500 + COUNT_MS, withTiming(1, { duration: 700, easing: Easing.inOut(Easing.cubic) }));
    burst.value = withDelay(500 + COUNT_MS, withSequence(withTiming(1, { duration: 750, easing: Easing.out(Easing.cubic) }), withTiming(1, { duration: 0 })));
    return () => clearInterval(tick);
  }, [burst, flip, n, open, reduceMotion, shine]);

  const card = useAnimatedStyle(() => ({
    opacity: interpolate(flip.value, [0, 0.3, 1], [0, 1, 1]),
    transform: [{ perspective: 900 }, { rotateY: `${interpolate(flip.value, [0, 1], [-100, 0])}deg` }, { scale: interpolate(flip.value, [0, 1], [0.7, 1]) }],
  }));
  const cardW = Math.min(width - 56, 340);
  const shineStyle = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(shine.value, [0, 1], [-160, cardW + 40]) }, { rotate: '18deg' }] }));

  if (!open || n == null) return null;
  return (
    <Modal transparent animationType="none" visible statusBarTranslucent onRequestClose={() => setOpen(false)}>
      <Animated.View
        entering={FadeIn.duration(260)}
        exiting={FadeOut.duration(220)}
        style={{ flex: 1, backgroundColor: 'rgba(8,10,9,0.88)', alignItems: 'center', justifyContent: 'center', padding: 28 }}
        accessibilityViewIsModal
      >
        <View style={{ alignItems: 'center', justifyContent: 'center' }}>
          {Array.from({ length: SPARKS }, (_, i) => (
            <Spark key={i} i={i} burst={burst} color={i % 2 ? c.climb : c.fine} />
          ))}
          <Animated.View
            exiting={reduceMotion ? undefined : ZoomOut.duration(260)}
            style={[
              {
                width: cardW,
                borderRadius: 28,
                paddingVertical: 30,
                paddingHorizontal: 24,
                alignItems: 'center',
                backgroundColor: c.accent,
                overflow: 'hidden',
                shadowColor: c.climb,
                shadowOpacity: 0.6,
                shadowRadius: 30,
                shadowOffset: { width: 0, height: 10 },
              },
              card,
            ]}
          >
            <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -60, bottom: -60, width: 90 }, shineStyle]}>
              <Svg width="100%" height="100%" preserveAspectRatio="none">
                <Defs>
                  <LinearGradient id="ascent-shine" x1="0" y1="0" x2="1" y2="0">
                    <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
                    <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0.55} />
                    <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill="url(#ascent-shine)" />
              </Svg>
            </Animated.View>
            {/* The goat waves you in, framed in a disc like a summit badge. */}
            <View style={{ width: 92, height: 92, borderRadius: 46, overflow: 'hidden', backgroundColor: withAlpha(c.onAccent, 0.18) }}>
              <View style={{ position: 'absolute', left: -4, top: 2 }}>
                <Goat size={100} />
              </View>
            </View>
            <Text style={{ color: c.onAccent, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 2.4, marginTop: 18 }}>FIRST ASCENT</Text>
            <Text
              accessibilityLabel={`Number ${n}`}
              style={{ color: c.onAccent, fontSize: 64, lineHeight: 72, marginTop: 4, ...numericStyle('semibold') }}
            >
              {formatAscentNo(shown)}
            </Text>
            <Text style={{ color: c.onAccent, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 8, opacity: 0.95 }}>
              You’re one of the first 100 hikers on Apex. This tag sits by your name for good.
            </Text>
          </Animated.View>
        </View>
        <PressScale
          to={0.95}
          accessibilityRole="button"
          accessibilityLabel="Wear it"
          onPress={() => {
            haptics.tapMedium();
            setOpen(false);
          }}
          style={{ marginTop: 28, minHeight: 52, minWidth: 200, borderRadius: 26, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 }}
        >
          <Text style={{ color: '#151515', fontFamily: fonts.uiSemibold, fontSize: 16 }}>Wear it</Text>
        </PressScale>
      </Animated.View>
    </Modal>
  );
}
