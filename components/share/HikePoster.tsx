import { Image } from 'expo-image';
import { forwardRef, useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

import { posterLineEm, posterLayout, posterLineStyle } from '@/lib/posterFit';
import { fallbackRidge, type PosterFacts, type PosterScore } from '@/lib/shareHike';
import { fonts, numericStyle } from '@/theme/tokens';

/** Drawn at 358 × 636 (about 9:16, a story) and scaled to `width`. */
export const POSTER_W = 358;
export const POSTER_H = 636;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const BONE = '#EDE6D6';
const NIGHT = '#121318';
const INK = '#2A1512';
const INK_SOFT = '#3A1F1A';
const GLOW = '#F6C795';
/** The rating colors as they read on the poster's dark foot. */
const TONES = { loved: '#5BBE84', fine: '#E0B04A', disliked: '#E2675A' } as const;
const DISC = 72;

/** The foreground ridge's top: low at 430, the high point at 280, clear of the numbers below. */
const RIDGE_BASE = 430;
const RIDGE_RISE = 150;
const SIDE = -6;

/** A smooth line through the points (Catmull-Rom as cubic Béziers). */
function smoothLine(points: [number, number][]): string {
  let d = `M${points[0]![0].toFixed(1)} ${points[0]![1].toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(points.length - 1, i + 2)]!;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}

function ridgeGeometry(heights: number[]) {
  const span = POSTER_W - SIDE * 2;
  const points = heights.map((h, i): [number, number] => [
    SIDE + (i / (heights.length - 1)) * span,
    RIDGE_BASE - h * RIDGE_RISE,
  ]);
  let top = 0;
  points.forEach((p, i) => {
    if (p[1] < points[top]![1]) top = i;
  });
  const line = smoothLine(points);
  // Long enough for the dash to cover the whole curve.
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]);
  }
  const fill = `${line} L${POSTER_W - SIDE} ${POSTER_H} L${SIDE} ${POSTER_H} Z`;
  return { line, fill, summit: points[top]!, length: Math.ceil(length * 1.08) };
}

/** Your score in a ring of its rating color: green, yellow or red. */
function ScoreRing({ score, s }: { score: PosterScore; s: number }) {
  const tone = TONES[score.bucket];
  const size = DISC * s;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 4 * s,
        borderColor: tone,
        backgroundColor: 'rgba(12,13,17,0.82)',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={score.value
          ? { ...numericStyle('semibold'), color: '#F4F1EA', fontSize: 23 * s, letterSpacing: -0.4 * s }
          : { fontFamily: fonts.uiSemibold, color: tone, fontSize: 15 * s }}
      >
        {score.value ?? score.label}
      </Text>
    </View>
  );
}

interface HikePosterProps {
  facts: PosterFacts;
  heights: number[] | null;
  width: number;
  play?: boolean;
  /** Your ranking of the trail, in the bottom corner. */
  score?: PosterScore | null;
  /** Your own photo behind it all, instead of the drawn sky. */
  photo?: string | null;
  /** The photo is drawn on the poster (true), or it couldn't be loaded (false). */
  onPhoto?: (drawn: boolean) => void;
  /** A new number loads the photo again after it failed. */
  photoAttempt?: number;
}

/**
 * The after-hike share card: your photo, or an alpenglow sky and two far
 * ridges, with the hike's own elevation as the near ridge, its route traced in
 * bone and the high point marked. The trail name and the big number are in
 * Anton; your score sits across from the number. `play` runs the trace; the
 * picture is complete once it settles. Square corners: whoever shows it rounds
 * them, so the shared picture fills a story to the edge.
 */
export const HikePoster = forwardRef<View, HikePosterProps>(
  function HikePoster({ facts, heights, width, play = true, score = null, photo = null, onPhoto, photoAttempt = 0 }, ref) {
    const s = width / POSTER_W;
    const height = POSTER_H * s;
    const reduce = useReducedMotion();
    const ridge = useMemo(() => ridgeGeometry(heights ?? fallbackRidge()), [heights]);

    const trace = useSharedValue(play && !reduce ? 0 : 1);
    const pin = useSharedValue(play && !reduce ? 0 : 1);
    useEffect(() => {
      if (!play || reduce) {
        trace.value = 1;
        pin.value = 1;
        return;
      }
      trace.value = withDelay(220, withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.cubic) }));
      pin.value = withDelay(1380, withSpring(1, { damping: 11, stiffness: 180 }));
    }, [play, reduce, trace, pin]);

    const routeProps = useAnimatedProps(() => ({ strokeDashoffset: ridge.length * (1 - trace.value) }));
    const pinProps = useAnimatedProps(() => ({ r: 6 * pin.value, strokeOpacity: pin.value }));
    const poleProps = useAnimatedProps(() => ({ strokeOpacity: pin.value }));

    const side = 22 * s;
    const inner = width - side * 2;
    const title = posterLayout(facts.title, inner);
    const titleSize = Math.min(title.fontSize, Math.round(60 * s));
    // The number leaves room for the score across from it.
    const heroRoom = inner - (score ? (DISC + 12) * s : 0);
    const heroSize = Math.min(Math.round(66 * s), Math.floor((heroRoom * 0.96) / posterLineEm(facts.hero.value)));
    const ink = photo ? '#FFFFFF' : INK;
    const inkSoft = photo ? 'rgba(255,255,255,0.92)' : INK_SOFT;
    const sentence = facts.hero.label ? `${[facts.hero.label, facts.tagline].filter(Boolean).join(', ')}.` : null;

    return (
      <View
        ref={ref}
        collapsable={false}
        style={{ width, height, overflow: 'hidden', backgroundColor: NIGHT }}
      >
        {photo ? <Image key={photoAttempt} source={{ uri: photo }} contentFit="cover" style={StyleSheet.absoluteFill} accessible={false} onDisplay={() => onPhoto?.(true)} onError={() => onPhoto?.(false)} /> : null}
        <Svg width={width} height={height} viewBox={`0 0 ${POSTER_W} ${POSTER_H}`} style={{ position: 'absolute' }}>
          <Defs>
            <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#F7CF9E" />
              <Stop offset="0.15" stopColor="#ECA273" />
              <Stop offset="0.3" stopColor="#BD6A5C" />
              <Stop offset="0.46" stopColor="#5B3443" />
              <Stop offset="0.66" stopColor="#1A1A20" />
              <Stop offset="1" stopColor={NIGHT} />
            </LinearGradient>
            <RadialGradient id="sun" cx="268" cy="168" r="120" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FFF0D8" stopOpacity="0.95" />
              <Stop offset="0.28" stopColor="#FFE0BC" stopOpacity="0.55" />
              <Stop offset="1" stopColor="#FFD3A8" stopOpacity="0" />
            </RadialGradient>
            <LinearGradient id="near" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#24202A" />
              <Stop offset="0.35" stopColor={NIGHT} />
            </LinearGradient>
            {/* Shades that hold the words on any photo and leave its middle alone. */}
            <LinearGradient id="photoShade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#0B0C10" stopOpacity="0.72" />
              <Stop offset="0.3" stopColor="#0B0C10" stopOpacity="0.12" />
              <Stop offset="0.5" stopColor="#0B0C10" stopOpacity="0" />
              <Stop offset="0.74" stopColor="#0B0C10" stopOpacity="0.72" />
              <Stop offset="1" stopColor="#0B0C10" stopOpacity="0.94" />
            </LinearGradient>
          </Defs>
          {photo ? (
            <Path d={`M0 0 H${POSTER_W} V${POSTER_H} H0 Z`} fill="url(#photoShade)" />
          ) : (
            <>
          <Path d={`M0 0 H${POSTER_W} V${POSTER_H} H0 Z`} fill="url(#sky)" />
          <Circle cx={268} cy={168} r={120} fill="url(#sun)" />
          <Circle cx={268} cy={168} r={28} fill="#FFF3E2" fillOpacity={0.7} />
          <Path
            d="M0 298 L34 276 L70 288 L112 250 L150 268 L190 238 L232 264 L276 230 L318 252 L358 236 L358 636 L0 636 Z"
            fill="#A35E5C"
            fillOpacity={0.55}
          />
          <Path
            d="M0 344 L46 314 L92 330 L142 292 L188 316 L238 278 L290 304 L330 282 L358 290 L358 636 L0 636 Z"
            fill="#5E3543"
            fillOpacity={0.88}
          />
          <Path d={ridge.fill} fill="url(#near)" />
            </>
          )}
          <AnimatedPath
            d={ridge.line}
            fill="none"
            stroke={BONE}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={[ridge.length, ridge.length]}
            animatedProps={routeProps}
          />
          <AnimatedPath
            d={`M${ridge.summit[0]} ${ridge.summit[1] - 8} V${ridge.summit[1] - 40}`}
            stroke={BONE}
            strokeWidth={1.5}
            strokeLinecap="round"
            animatedProps={poleProps}
          />
          <AnimatedCircle
            cx={ridge.summit[0]}
            cy={ridge.summit[1]}
            fill={NIGHT}
            stroke={BONE}
            strokeWidth={3}
            animatedProps={pinProps}
          />
        </Svg>

        <View style={{ position: 'absolute', left: side, right: side, top: side }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text
              numberOfLines={1}
              style={{ flex: 1, fontFamily: fonts.mono, fontSize: 11 * s, letterSpacing: 1.6 * s, color: inkSoft }}
            >
              {facts.eyebrow ?? ''}
            </Text>
            <Text style={{ fontFamily: fonts.uiSemibold, fontSize: 13 * s, color: inkSoft, marginLeft: 8 }}>Apex</Text>
          </View>
          <View style={{ marginTop: 12 * s }}>
            {title.lines.map((line, index) => (
              <Text
                key={index}
                numberOfLines={1}
                style={[
                  { fontFamily: fonts.poster, fontSize: titleSize, color: ink, letterSpacing: 0.5 },
                  posterLineStyle(titleSize, index, 0.98, index === title.lines.length - 1),
                ]}
              >
                {line}
              </Text>
            ))}
          </View>
        </View>

        <View style={{ position: 'absolute', left: side, right: side, bottom: side }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text
                numberOfLines={1}
                style={[{ fontFamily: fonts.poster, fontSize: heroSize, color: GLOW }, posterLineStyle(heroSize, 0, 0.98, true)]}
              >
                {facts.hero.value}
              </Text>
              {sentence ? (
                <Text style={{ marginTop: 6 * s, fontFamily: fonts.ui, fontSize: 14 * s, lineHeight: 19 * s, color: '#D9D4C8' }}>
                  {sentence}
                </Text>
              ) : null}
            </View>
            {score ? <ScoreRing score={score} s={s} /> : null}
          </View>
          {facts.stats.length > 0 ? (
            <View
              style={{
                flexDirection: 'row',
                marginTop: 14 * s,
                paddingTop: 12 * s,
                borderTopWidth: 1,
                borderTopColor: 'rgba(237,230,214,0.18)',
              }}
            >
              {facts.stats.map((stat) => (
                <View key={stat.label} style={{ flex: 1 }}>
                  <Text style={{ fontFamily: fonts.mono, fontSize: 10 * s, letterSpacing: 1.2 * s, color: '#A3A69E' }}>
                    {stat.label}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      marginTop: 2 * s,
                      fontFamily: fonts.uiSemibold,
                      fontSize: 17 * s,
                      color: stat.tone === 'streak' ? '#5BBE84' : '#F4F1EA',
                    }}
                  >
                    {stat.value}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </View>
    );
  },
);
