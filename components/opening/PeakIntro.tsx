import { Canvas, Path, Skia, type SkPath } from '@shopify/react-native-skia';
import { useCallback, useEffect } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type FrameInfo,
} from 'react-native-reanimated';

import { introFrame, introProgress, nextElapsed } from '@/lib/peakIntro';
import { palettes } from '@/theme/tokens';

import { PEAK_STONE, SNOW } from './peakColors';

const dark = palettes.dark;
const REDUCED_FADE_MS = 350;

type PeakIntroProps = {
  /** Starts the animation; until then it holds the splash frame. */
  play: boolean;
  /** Called once, when the opening screen is fully uncovered. */
  onDone: () => void;
};

/**
 * Built point by point: this runs for every shape on every frame, too often to
 * write out an SVG string and parse it back.
 */
function toPath(points: number[], holes: number[][] = [], cover?: { width: number; height: number }): SkPath {
  'worklet';
  const path = Skia.PathBuilder.Make();
  if (cover) path.addRect(Skia.XYWHRect(0, 0, cover.width, cover.height));
  const add = (pts: number[]) => {
    if (pts.length === 0) return;
    path.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) path.lineTo(pts[i], pts[i + 1]);
    path.close();
  };
  add(points);
  for (const hole of holes) add(hole);
  return path.detach();
}

/**
 * Picks up from the native splash: the A in APEX becomes a peak, the camera
 * pushes into it, and the peak opens like a window onto the opening photo
 * underneath. Drawn with Skia on the UI thread. Reduce Motion gets a fade.
 * It counts frames, not wall-clock time, so a busy launch pauses it instead of
 * making it jump.
 */
export function PeakIntro({ play, onDone }: PeakIntroProps) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const elapsed = useSharedValue(0);
  const finished = useSharedValue(false);
  const fade = useSharedValue(1);

  const onFrame = useCallback(
    (info: FrameInfo) => {
      'worklet';
      if (finished.value) return;
      elapsed.value = nextElapsed(elapsed.value, info.timeSincePreviousFrame);
      if (introProgress(elapsed.value) >= 1) {
        finished.value = true;
        runOnJS(onDone)();
      }
    },
    [elapsed, finished, onDone],
  );
  const clock = useFrameCallback(onFrame, false);

  useEffect(() => {
    if (!play) return;
    if (reduceMotion) {
      fade.value = withTiming(0, { duration: REDUCED_FADE_MS }, (ended) => {
        if (ended) runOnJS(onDone)();
      });
      return;
    }
    clock.setActive(true);
    return () => clock.setActive(false);
  }, [play, reduceMotion, onDone, clock, fade]);

  const frame = useDerivedValue(() => introFrame(introProgress(elapsed.value), width, height));

  // The dark cover, with the peak cut out of it once the peak becomes a window.
  const cover = useDerivedValue(() => toPath(frame.value.window ?? [], [], { width, height }));
  const peak = useDerivedValue(() => toPath(frame.value.peak.points));
  const bar = useDerivedValue(() => toPath(frame.value.bar.points));
  const cap = useDerivedValue(() => toPath(frame.value.cap.points));
  const p = useDerivedValue(() => toPath(frame.value.letters[0].points, frame.value.letters[0].holes));
  const e = useDerivedValue(() => toPath(frame.value.letters[1].points));
  // The X's two bars in one path; winding fill keeps the crossing solid.
  const x = useDerivedValue(() => toPath(frame.value.letters[2].points, [frame.value.letters[3].points]));

  const peakColor = useDerivedValue(() => interpolateColor(frame.value.tone, [0, 1], [dark.fg, PEAK_STONE]));
  const peakAlpha = useDerivedValue(() => frame.value.peak.alpha);
  const barAlpha = useDerivedValue(() => frame.value.bar.alpha);
  const capAlpha = useDerivedValue(() => frame.value.cap.alpha);
  const pAlpha = useDerivedValue(() => frame.value.letters[0].alpha);
  const eAlpha = useDerivedValue(() => frame.value.letters[1].alpha);
  const xAlpha = useDerivedValue(() => frame.value.letters[2].alpha);
  const coverStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, coverStyle]} pointerEvents="none" accessible={false}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Path path={cover} color={dark.bg} fillType="evenOdd" />
        <Path path={peak} color={peakColor} opacity={peakAlpha} />
        <Path path={bar} color={dark.fg} opacity={barAlpha} />
        <Path path={cap} color={SNOW} opacity={capAlpha} />
        <Path path={p} color={dark.fg} opacity={pAlpha} fillType="evenOdd" />
        <Path path={e} color={dark.fg} opacity={eAlpha} />
        <Path path={x} color={dark.fg} opacity={xAlpha} />
      </Canvas>
    </Animated.View>
  );
}
