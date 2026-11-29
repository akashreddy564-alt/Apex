import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { DrawIn } from '@/components/motion';
import { useAuth } from '@/hooks/useAuth';
import { useColors } from '@/hooks/useColors';
import { useFirstAscent } from '@/hooks/useFirstAscent';
import { ascentA11yLabel, formatAscentNo } from '@/lib/firstAscent';
import { PEAK_SHAPE, SNOW_CAP, toSvgPath, type Pt } from '@/lib/peakIntro';
import { fonts, numericStyle } from '@/theme/tokens';

const flat = (pts: readonly (readonly [number, number])[]) => pts.flatMap(([x, y]) => [x, y]);
/** The same peak the launch intro turns the A into. */
const PEAK_D = toSvgPath(flat(PEAK_SHAPE));
const SNOW_D = toSvgPath(flat(SNOW_CAP));
const VIEW_BOX = '-50 -12 180 112';
const ASPECT = 180 / 112;
/** How long the one-time draw plays before the settled badge. */
const UNLOCK_MS = 1100;

const seenKey = (userId: string) => `apex-first-ascent-seen:${userId}`;

function strokeOf(pts: readonly Pt[]): { d: string; length: number } {
  let d = '';
  let length = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i]!;
    d += `${i === 0 ? 'M' : 'L'}${x} ${y}`;
    if (i > 0) {
      const [px, py] = pts[i - 1]!;
      length += Math.hypot(x - px, y - py);
    }
  }
  return { d, length: Math.ceil(length + 2) };
}

/** The ridge, then the snow cap, stroked with DrawIn. Same geometry as the filled glyph. */
const RIDGE = strokeOf(PEAK_SHAPE.slice(0, 4));
const SNOW_STROKE = strokeOf(SNOW_CAP);

function PeakGlyph({ height, rock, snow }: { height: number; rock: string; snow: string }) {
  return (
    <Svg width={height * ASPECT} height={height} viewBox={VIEW_BOX}>
      <Path d={PEAK_D} fill={rock} />
      <Path d={SNOW_D} fill={snow} />
    </Svg>
  );
}

function DrawingPeak({ height, rock, snow }: { height: number; rock: string; snow: string }) {
  return (
    <Svg width={height * ASPECT} height={height} viewBox={VIEW_BOX}>
      <DrawIn d={RIDGE.d} stroke={rock} strokeWidth={8} length={RIDGE.length} duration={680} />
      <DrawIn d={SNOW_STROKE.d} stroke={snow} strokeWidth={6} length={SNOW_STROKE.length} duration={380} delay={420} />
    </Svg>
  );
}

type FirstAscentBadgeProps = {
  userId: string | null | undefined;
  /** `lg` on a profile, `sm` beside a name in a list or feed. */
  size?: 'sm' | 'lg';
  /** Spacing from the name above. Only applies when there's a badge to show. */
  style?: StyleProp<ViewStyle>;
};

function BadgeChrome({
  n,
  size,
  style,
  draw,
  revealText,
}: {
  n: number;
  size: 'sm' | 'lg';
  style?: StyleProp<ViewStyle>;
  draw: boolean;
  revealText: boolean;
}) {
  const c = useColors();
  const reduceMotion = useReducedMotion();
  const hideWords = revealText && !reduceMotion;
  const textOpacity = useSharedValue(hideWords ? 0 : 1);
  useEffect(() => {
    textOpacity.value = hideWords ? withDelay(640, withTiming(1, { duration: 280 })) : 1;
  }, [hideWords, textOpacity]);
  const textFade = useAnimatedStyle(() => ({ opacity: textOpacity.value }));
  const glyphH = size === 'lg' ? 14 : 10;
  const rock = size === 'lg' ? c.fgFaint : c.fgMuted;
  const snow = size === 'lg' ? c.bg : c.fg;
  const glyph = draw ? <DrawingPeak height={glyphH} rock={rock} snow={snow} /> : <PeakGlyph height={glyphH} rock={rock} snow={snow} />;
  const words = (
    <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: size === 'lg' ? 8 : 0 }, textFade]}>
      {size === 'lg' ? (
        <>
          <Text
            style={{
              color: c.bg,
              fontFamily: fonts.mono,
              fontSize: 11,
              letterSpacing: 1.6,
            }}
          >
            FIRST ASCENT
          </Text>
          <Text
            style={{
              ...numericStyle('semibold'),
              color: c.bg,
              fontSize: 14,
              letterSpacing: 0.4,
            }}
          >
            {formatAscentNo(n)}
          </Text>
        </>
      ) : (
        <Text
          style={{
            color: c.fgMuted,
            fontFamily: fonts.mono,
            fontSize: 11,
            letterSpacing: 1,
          }}
        >
          FIRST ASCENT <Text style={{ color: c.fg2 }}>{formatAscentNo(n)}</Text>
        </Text>
      )}
    </Animated.View>
  );

  if (size === 'lg') {
    return (
      <View
        accessible
        accessibilityLabel={ascentA11yLabel(n)}
        style={[
          {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingLeft: 10,
            paddingRight: 12,
            paddingVertical: 6,
            borderRadius: 999,
            backgroundColor: c.fg,
          },
          style,
        ]}
      >
        {glyph}
        {words}
      </View>
    );
  }

  return (
    <View
      accessible
      accessibilityLabel={ascentA11yLabel(n)}
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 5 }, style]}
    >
      {glyph}
      {words}
    </View>
  );
}

/**
 * "FIRST ASCENT #007" for the first 100 hikers on Apex. Renders nothing for
 * everyone else, so it can sit beside any name.
 *
 * The first time this signed-in hiker sees their own number, the peak from
 * lib/peakIntro draws in (DrawIn, this repo) and then the badge is the
 * settled one. Anyone else's badge is that settled badge, always.
 * Reduce Motion skips the draw and shows the settled badge.
 */
export function FirstAscentBadge({ userId, size = 'sm', style }: FirstAscentBadgeProps) {
  const n = useFirstAscent(userId);
  const reduceMotion = useReducedMotion();
  const { session, ready } = useAuth();
  const own = Boolean(ready && session?.user.id && userId && session.user.id === userId && n != null);
  const [seen, setSeen] = useState<boolean | null>(null);

  useEffect(() => {
    if (!own || !userId) return;
    let cancel = false;
    void AsyncStorage.getItem(seenKey(userId))
      .then((value) => {
        if (!cancel) setSeen(value === '1');
      })
      .catch(() => {
        if (!cancel) setSeen(true);
      });
    return () => {
      cancel = true;
    };
  }, [own, userId]);

  const finish = useCallback(() => {
    if (!userId) return;
    setSeen(true);
    void AsyncStorage.setItem(seenKey(userId), '1').catch(() => undefined);
  }, [userId]);

  const phase = !own || seen === true ? 'static' : seen === null ? 'wait' : 'play';

  useEffect(() => {
    if (phase !== 'play' || !userId) return;
    // Count it as seen when it starts, so leaving halfway does not replay it.
    void AsyncStorage.setItem(seenKey(userId), '1').catch(() => undefined);
    if (!reduceMotion) return;
    finish();
  }, [finish, phase, reduceMotion, userId]);

  useEffect(() => {
    if (phase !== 'play' || reduceMotion) return;
    const timer = setTimeout(finish, UNLOCK_MS);
    return () => clearTimeout(timer);
  }, [finish, phase, reduceMotion]);

  // While the read is in flight, keep the settled badge on screen. A missing
  // number is the only reason to render nothing. A storage error leaves `seen`
  // true, so the draw never starts.
  if (n == null) return null;
  const playing = phase === 'play' && !reduceMotion;
  return <BadgeChrome n={n} size={size} style={style} draw={playing} revealText={playing} />;
}
