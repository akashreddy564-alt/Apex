import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Line, Path } from 'react-native-svg';

import { DrawIn } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import type { Cell, RidgePuzzle } from '@/lib/ridge/puzzle';
import { withAlpha } from '@/theme/color';
import { fonts } from '@/theme/tokens';

/** The route's one accent. Sage on the zinc board. */
export const RIDGE_SAGE = '#8B9A6D';
const INK = '#141614';
const GAP = 4;
const POP = { damping: 14, stiffness: 420, mass: 0.5 };

interface Layout {
  side: number;
  cols: number;
  rows: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

function hitCell(x: number, y: number, layout: Layout): Cell | null {
  if (layout.side <= 0) return null;
  const localX = x - layout.left;
  const localY = y - layout.top;
  const stride = layout.side + GAP;
  const c = Math.floor(localX / stride);
  const r = Math.floor(localY / stride);
  if (r < 0 || c < 0 || r >= layout.rows || c >= layout.cols) return null;
  if (localX - c * stride > layout.side || localY - r * stride > layout.side) return null;
  return { r, c };
}

function CellFace({
  side,
  filled,
  head,
  blocked,
  cairn,
  start,
  border,
  surface,
  bg,
}: {
  side: number;
  filled: boolean;
  head: boolean;
  blocked: boolean;
  cairn: number | null;
  start: boolean;
  border: string;
  surface: string;
  bg: string;
}) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const wasFilled = useRef(filled);
  useEffect(() => {
    if (filled && !wasFilled.current && !reduceMotion) {
      scale.value = 0.86;
      scale.value = withSpring(1, POP);
    }
    wasFilled.current = filled;
  }, [filled, reduceMotion, scale]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          width: side,
          height: side,
          borderRadius: 8,
          backgroundColor: blocked ? bg : filled ? withAlpha(RIDGE_SAGE, head ? 0.38 : 0.18) : surface,
          borderWidth: blocked ? 0 : start || head ? 1.5 : 1,
          borderColor: blocked ? 'transparent' : start || head ? RIDGE_SAGE : border,
          overflow: 'hidden',
        },
        animated,
      ]}
    >
      {blocked ? (
        <Svg width={side} height={side}>
          <Line x1={7} y1={side - 7} x2={side - 7} y2={7} stroke={border} strokeWidth={1} />
        </Svg>
      ) : null}
    </Animated.View>
  );
}

function CairnBadge({
  side,
  n,
  filled,
  head,
  surface,
}: {
  side: number;
  n: number;
  filled: boolean;
  head: boolean;
  surface: string;
}) {
  const ink = head || filled;
  return (
    <View
      pointerEvents="none"
      style={{
        minWidth: Math.round(side * 0.46),
        height: Math.round(side * 0.46),
        paddingHorizontal: 4,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: ink ? RIDGE_SAGE : surface,
        borderWidth: ink ? 0 : 1,
        borderColor: RIDGE_SAGE,
      }}
    >
      <Text
        maxFontSizeMultiplier={1}
        style={{ color: ink ? INK : RIDGE_SAGE, fontFamily: fonts.uiSemibold, fontSize: Math.max(13, Math.round(side * 0.3)) }}
      >
        {n}
      </Text>
    </View>
  );
}

/**
 * The day's mountainside. Drag or tap. Cairn 1 is the only start; stepping
 * back onto the previous cell undoes. Screen-reader buttons sit on the cells
 * without taking the finger away from the drag.
 */
export function RidgeBoard({
  puzzle,
  path,
  enabled,
  rejectNonce,
  celebrate,
  onStep,
}: {
  puzzle: RidgePuzzle;
  path: readonly Cell[];
  enabled: boolean;
  rejectNonce: number;
  celebrate: boolean;
  onStep: (r: number, c: number) => void;
}) {
  const c = useColors();
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const layout = useMemo<Layout>(() => {
    // Cap the cell so a wide window doesn't grow a poster-sized grid. The
    // board is only as tall as the grid, so it sits under the rules instead
    // of floating in the leftover space.
    const side =
      width > 0 ? Math.min(72, Math.floor((width - GAP * (puzzle.cols - 1)) / puzzle.cols)) : 0;
    const gridW = puzzle.cols * side + GAP * (puzzle.cols - 1);
    const gridH = puzzle.rows * side + GAP * (puzzle.rows - 1);
    return {
      side,
      cols: puzzle.cols,
      rows: puzzle.rows,
      left: Math.max(0, (width - gridW) / 2),
      top: 0,
      width,
      height: gridH,
    };
  }, [puzzle.cols, puzzle.rows, width]);

  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const lastKey = useRef('');
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  const touch = useCallback((x: number, y: number) => {
    const hit = hitCell(x, y, layoutRef.current);
    if (!hit) return;
    const key = `${hit.r},${hit.c}`;
    if (key === lastKey.current) return;
    lastKey.current = key;
    onStepRef.current(hit.r, hit.c);
  }, []);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .minDistance(0)
        .runOnJS(true)
        .onBegin((event) => {
          lastKey.current = '';
          touch(event.x, event.y);
        })
        .onUpdate((event) => touch(event.x, event.y))
        .onFinalize(() => {
          lastKey.current = '';
        }),
    [enabled, touch],
  );

  const shift = useSharedValue(0);
  useEffect(() => {
    if (rejectNonce === 0 || reduceMotion) return;
    shift.value = withSequence(
      withTiming(6, { duration: 40 }),
      withTiming(-5, { duration: 40 }),
      withTiming(3, { duration: 40 }),
      withTiming(0, { duration: 50 }),
    );
  }, [reduceMotion, rejectNonce, shift]);
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: shift.value }] }));

  const blocked = useMemo(() => new Set(puzzle.blocked.map((cell) => `${cell.r},${cell.c}`)), [puzzle.blocked]);
  const cairns = useMemo(() => new Map(puzzle.cairns.map((cell, i) => [`${cell.r},${cell.c}`, i + 1])), [puzzle.cairns]);
  const onPath = useMemo(() => new Set(path.map((cell) => `${cell.r},${cell.c}`)), [path]);
  const head = path[path.length - 1] ?? null;

  const points = path.map((cell) => ({
    x: layout.left + cell.c * (layout.side + GAP) + layout.side / 2,
    y: layout.top + cell.r * (layout.side + GAP) + layout.side / 2,
  }));
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  }
  const d = points.map((point, i) => `${i === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');
  const stroke = Math.max(4, layout.side * 0.16);

  const faces = [];
  const badges = [];
  const buttons = [];
  for (let r = 0; r < puzzle.rows; r++) {
    for (let col = 0; col < puzzle.cols; col++) {
      const key = `${r},${col}`;
      const cairn = cairns.get(key) ?? null;
      const isBlocked = blocked.has(key);
      const filled = onPath.has(key);
      const isHead = head != null && head.r === r && head.c === col;
      const position = {
        position: 'absolute' as const,
        left: layout.left + col * (layout.side + GAP),
        top: layout.top + r * (layout.side + GAP),
        width: layout.side,
        height: layout.side,
        alignItems: 'center' as const,
        justifyContent: 'center' as const,
      };
      const label = isBlocked
        ? `Cliff, row ${r + 1}, column ${col + 1}`
        : cairn
          ? `Cairn ${cairn}, row ${r + 1}, column ${col + 1}`
          : filled
            ? `On the route, row ${r + 1}, column ${col + 1}`
            : `Open, row ${r + 1}, column ${col + 1}`;
      faces.push(
        <View key={key} style={position}>
          <CellFace
            side={layout.side}
            filled={filled}
            head={isHead}
            blocked={isBlocked}
            cairn={cairn}
            start={path.length === 0 && cairn === 1}
            border={c.border}
            surface={c.surface}
            bg={c.bg}
          />
        </View>,
      );
      if (!isBlocked && (cairn != null || isHead)) {
        badges.push(
          <View key={key} style={position} pointerEvents="none">
            {cairn != null ? (
              <CairnBadge side={layout.side} n={cairn} filled={filled} head={isHead} surface={c.surface} />
            ) : (
              <View
                style={{
                  width: Math.max(8, layout.side * 0.18),
                  height: Math.max(8, layout.side * 0.18),
                  borderRadius: 999,
                  backgroundColor: RIDGE_SAGE,
                }}
              />
            )}
          </View>,
        );
      }
      buttons.push(
        <Pressable
          key={key}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint="Adds the cell to the route. The previous cell takes a step back."
          disabled={!enabled}
          onPress={() => onStep(r, col)}
          pointerEvents="none"
          style={position}
        />,
      );
    }
  }

  return (
    <GestureDetector gesture={pan} touchAction="none" userSelect="none">
      <View
        collapsable={false}
        style={{ width: '100%', height: layout.height > 0 ? layout.height : 8 }}
        onLayout={(event) => {
          const next = event.nativeEvent.layout.width;
          setWidth((prev) => (prev === next ? prev : next));
        }}
      >
        {layout.side > 0 ? (
          <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, shake]}>
            {faces}
            {points.length > 1 ? (
              <Svg width={layout.width} height={layout.height} style={StyleSheet.absoluteFill} pointerEvents="none">
                {celebrate && !reduceMotion ? (
                  <DrawIn d={d} stroke={RIDGE_SAGE} strokeWidth={stroke} length={Math.max(1, length)} duration={680} />
                ) : (
                  <Path d={d} stroke={RIDGE_SAGE} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                )}
              </Svg>
            ) : null}
            {badges}
            {buttons}
          </Animated.View>
        ) : null}
      </View>
    </GestureDetector>
  );
}
