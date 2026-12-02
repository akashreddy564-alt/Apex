import { Flame } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import { Odometer } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { MAX_GUESSES } from '@/lib/summit';
import { withAlpha } from '@/theme/color';
import { fonts } from '@/theme/tokens';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

/** One contour line swelling out from the result, once. */
function Ring({ delay, color }: { delay: number; color: string }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(delay, withTiming(1, { duration: 1500, easing: EASE_OUT })));
  }, [delay, t]);
  const style = useAnimatedStyle(() => ({ opacity: (1 - t.get()) * 0.55, transform: [{ scale: 0.5 + t.get() * 1.6 }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', alignSelf: 'center', top: 6, width: 220, height: 120, borderRadius: 110, borderWidth: 1.5, borderColor: color }, style]}
    />
  );
}

function headline(guesses: number): string {
  if (guesses === 1) return 'First try. Unreal.';
  if (guesses === 2) return 'Sharp eyes.';
  if (guesses <= 4) return 'Nailed it.';
  return 'Clutch.';
}

/**
 * The win: rises in, contour rings ripple out from the score, and the streak
 * ticks over from yesterday's number to today's.
 */
export function SummitVictory({ guesses, streak, best, name }: { guesses: number; streak: number; best: number; name: string }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const lift = useSharedValue(reduced ? 1 : 0);
  const [shown, setShown] = useState(reduced ? streak : Math.max(0, streak - 1));

  useEffect(() => {
    if (!reduced) lift.set(withSpring(1, { duration: 520, dampingRatio: 0.85 }));
    const handle = setTimeout(() => setShown(streak), reduced ? 0 : 700);
    return () => clearTimeout(handle);
  }, [lift, reduced, streak]);

  const rise = useAnimatedStyle(() => ({
    opacity: lift.get(),
    transform: [{ translateY: (1 - lift.get()) * 16 }, { scale: 0.96 + lift.get() * 0.04 }],
  }));

  const newBest = streak > 1 && streak >= best;

  return (
    <Animated.View
      accessibilityRole="summary"
      accessibilityLabel={`${headline(guesses)} ${name} in ${guesses} of ${MAX_GUESSES}. ${streak} day streak.`}
      style={[
        {
          borderRadius: 22,
          borderWidth: 1,
          borderColor: withAlpha(c.streak, 0.45),
          backgroundColor: withAlpha(c.streak, 0.08),
          paddingTop: 16,
          paddingBottom: 14,
          paddingHorizontal: 16,
          overflow: 'hidden',
        },
        rise,
      ]}
    >
      {reduced ? null : (
        <>
          <Ring delay={80} color={c.streak} />
          <Ring delay={360} color={c.streak} />
          <Ring delay={640} color={c.streak} />
        </>
      )}
      <Text style={{ color: c.streak, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.4, textAlign: 'center' }}>
        GOT IT IN {guesses}/{MAX_GUESSES}
      </Text>
      <Text style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 30, lineHeight: 34, textAlign: 'center', marginTop: 6 }}>{name}</Text>
      <Text style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 15, textAlign: 'center', marginTop: 2 }}>{headline(guesses)}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 12 }}>
        {Array.from({ length: MAX_GUESSES }, (_, i) => (
          <View
            key={i}
            style={{
              width: 22,
              height: 6,
              borderRadius: 3,
              backgroundColor: i < guesses - 1 ? c.fgFaint : i === guesses - 1 ? c.streak : withAlpha(c.fgFaint, 0.25),
            }}
          />
        ))}
      </View>
      <View style={{ height: 1, backgroundColor: withAlpha(c.streak, 0.25), marginVertical: 14 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <Flame size={20} color={c.climb} fill={c.climb} strokeWidth={1.8} />
        <Odometer value={shown} format={(n) => String(n)} size={24} color={c.fg} />
        <Text style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 15 }}>day streak</Text>
        {newBest ? (
          <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: withAlpha(c.climb, 0.18) }}>
            <Text style={{ color: c.climb, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.8 }}>BEST</Text>
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}
