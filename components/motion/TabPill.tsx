import { CommonActions } from 'expo-router/build/react-navigation/native';
import { BottomTabBar, type BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { useColors, useResolvedAppearance } from '@/hooks/useColors';
import { landingSlot, pillEdges, rubberBand, slotAt, slotCenter, slotWidth, type Row } from '@/lib/tabPill';
import { TAB_BAR_BODY, TAB_BAR_PAD_BOTTOM, TAB_BAR_PAD_TOP } from '@/theme/tokens';
import { withAlpha } from '@/theme/color';

import { haptics } from './haptics';

/**
 * The JS tab bar (Android, web) with a glass pill under the selected tab.
 * On a switch the pill's two edges spring separately: the edge on the side
 * it's heading leads, the other trails, so it stretches toward the new tab
 * and gathers back in with a small overshoot. A highlight band inside it
 * slides against the travel, like light catching a moving lens. Drag along
 * the bar and the pill follows the finger, ticking at each tab, then lands
 * where the fling points. A light haptic fires as it lands.
 *
 * Only the pill moves; screens cut (`animation: 'none'` in the layout).
 * Reduce Motion: the pill jumps, no stretch or sheen; the haptic and the
 * drag stay. iOS uses the system's own Liquid Glass bar instead.
 */

/** Leading edge: quick, with a little overshoot so it lands with a bounce. */
const LEAD = { duration: 340, dampingRatio: 0.72 };
/** Trailing edge: later and fully damped, so the pill gathers in behind. */
const TRAIL = { duration: 520, dampingRatio: 0.92 };
/** Release from a drag: both edges carry the fling. */
const RELEASE = { duration: 420, dampingRatio: 0.8 };

const PILL_HEIGHT = 46;
/** Pixels a released pill counts as "there" for the landing haptic. */
const LANDED = 1.5;

type PillState = {
  left: SharedValue<number>;
  right: SharedValue<number>;
  /** Travel direction: 1 right, -1 left. Drives the stretch side and the sheen. */
  dir: SharedValue<number>;
  /** The pill's resting width; stretch is measured against it. */
  rest: SharedValue<number>;
  onWidth: (width: number) => void;
};

const PillContext = createContext<PillState | null>(null);

/** When the user last pressed a tab. Only their switches buzz; code-driven ones (the tour, Start a hike) land silently. */
let lastTabPress = 0;

/** Call from the tabs' `tabPress` listener. */
export function noteTabPress(): void {
  lastTabPress = Date.now();
}

/** The `tabBar` for the JS tabs: the stock bar, plus the pill and a drag. */
export function GlassTabBar(props: BottomTabBarProps) {
  const { state, navigation } = props;
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const count = state.routes.length;
  const pad = Math.max(insets.left, insets.right);

  const width = useSharedValue(0);
  const left = useSharedValue(0);
  const right = useSharedValue(0);
  const dir = useSharedValue(1);
  const rest = useSharedValue(1);
  /** The tab the pill is heading for; -1 before the first layout. */
  const goal = useSharedValue(-1);
  /** True from a switch until the landing haptic fires. */
  const armed = useSharedValue(false);
  const dragging = useSharedValue(false);
  const dragStart = useSharedValue(0);
  const dragWidth = useSharedValue(0);
  const hovered = useSharedValue(-1);

  const dragged = useWebDragGuard();

  const latest = useRef(state);
  latest.current = state;

  const row = useCallback((w: number): Row => ({ width: w, pad, count }), [count, pad]);

  /** Spring the pill to tab `index`, leading with the edge on the side it travels. */
  const moveTo = useCallback(
    (index: number) => {
      const w = width.get();
      if (w <= 0) return;
      const to = pillEdges(row(w), index);
      goal.set(index);
      const byUser = Date.now() - lastTabPress < 600;
      if (reduceMotion) {
        armed.set(byUser);
        left.set(to.left);
        right.set(to.right);
        return;
      }
      const goingRight = to.left > left.get();
      if (to.left === left.get() && to.right === right.get()) return;
      dir.set(goingRight ? 1 : -1);
      armed.set(byUser);
      left.set(withSpring(to.left, goingRight ? TRAIL : LEAD));
      right.set(withSpring(to.right, goingRight ? LEAD : TRAIL));
    },
    [armed, dir, goal, left, reduceMotion, right, row, width],
  );

  // Follow the focused tab however it changed: a tap, the drag, a deep link, the tour.
  useEffect(() => {
    if (goal.get() !== state.index) moveTo(state.index);
  }, [goal, moveTo, state.index]);

  const onWidth = useCallback(
    (w: number) => {
      if (w === width.get()) return;
      width.set(w);
      const r0 = pillEdges(row(w), 0);
      rest.set(Math.max(1, r0.right - r0.left));
      // First layout, rotation, a resized window: snap, don't animate.
      const to = pillEdges(row(w), latest.current.index);
      goal.set(latest.current.index);
      left.set(to.left);
      right.set(to.right);
    },
    [goal, left, rest, right, row, width],
  );

  /** What a tap on that tab does, so a drag that lands there behaves the same. */
  const select = useCallback(
    (index: number) => {
      const s = latest.current;
      const route = s.routes[index];
      // Back where it started: the pill is already springing home. A tabPress
      // here would read as a re-tap and scroll the screen to the top.
      if (!route || index === s.index) return;
      const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!event.defaultPrevented) {
        navigation.dispatch({ ...CommonActions.navigate(route), target: s.key });
      } else {
        // Refused: go back to the tab that's still focused.
        moveTo(s.index);
      }
    },
    [moveTo, navigation],
  );

  // The landing haptic, the frame the trailing edge arrives, not when the spring's tail finishes.
  useAnimatedReaction(
    () => {
      if (!armed.get() || dragging.get() || goal.get() < 0) return false;
      const to = pillEdges({ width: width.get(), pad, count }, goal.get());
      return Math.abs(left.get() - to.left) < LANDED && Math.abs(right.get() - to.right) < LANDED;
    },
    (landed, was) => {
      if (landed && !was) {
        armed.set(false);
        scheduleOnRN(haptics.tapLight);
      }
    },
    [count, pad],
  );

  // A selection tick each time the dragged pill crosses into another tab.
  useAnimatedReaction(
    () => (dragging.get() ? hovered.get() : -1),
    (now, was) => {
      if (now >= 0 && was !== null && was >= 0 && now !== was) scheduleOnRN(haptics.select);
    },
  );

  const pan = useMemo(
    () =>
      Gesture.Pan()
        // Horizontal only, and only after a real move, so taps still reach the tabs.
        .activeOffsetX([-10, 10])
        .failOffsetY([-14, 14])
        .onStart(() => {
          cancelAnimation(left);
          cancelAnimation(right);
          const r = { width: width.get(), pad, count };
          const l = left.get();
          const rt = right.get();
          dragging.set(true);
          armed.set(false);
          dragWidth.set(rest.get());
          dragStart.set((l + rt) / 2);
          hovered.set(slotAt(r, (l + rt) / 2));
          scheduleOnRN(dragged, true);
        })
        .onUpdate((e) => {
          const r = { width: width.get(), pad, count };
          const half = dragWidth.get() / 2;
          const center = rubberBand(
            dragStart.get() + e.translationX,
            slotCenter(r, 0),
            slotCenter(r, count - 1),
            slotWidth(r) * 0.35,
          );
          // The faster the finger, the more the pill smears behind it.
          const smear = reduceMotion ? 0 : Math.min(18, Math.abs(e.velocityX) * 0.012);
          const goingRight = e.velocityX >= 0;
          dir.set(goingRight ? 1 : -1);
          left.set(center - half - (goingRight ? smear : 0));
          right.set(center + half + (goingRight ? 0 : smear));
          hovered.set(slotAt(r, center));
        })
        .onEnd((e) => {
          const r = { width: width.get(), pad, count };
          const center = (left.get() + right.get()) / 2;
          const index = landingSlot(r, center, e.velocityX);
          const to = pillEdges(r, index);
          goal.set(index);
          armed.set(true);
          if (reduceMotion) {
            left.set(to.left);
            right.set(to.right);
          } else {
            left.set(withSpring(to.left, { ...RELEASE, velocity: e.velocityX }));
            right.set(withSpring(to.right, { ...RELEASE, velocity: e.velocityX }));
          }
          scheduleOnRN(select, index);
        })
        .onFinalize(() => {
          dragging.set(false);
          scheduleOnRN(dragged, false);
        }),
    [armed, count, dir, dragStart, dragWidth, dragged, dragging, goal, hovered, left, pad, reduceMotion, rest, right, select, width],
  );

  const pill = useMemo<PillState>(() => ({ left, right, dir, rest, onWidth }), [dir, left, onWidth, rest, right]);

  return (
    <PillContext.Provider value={pill}>
      <GestureDetector gesture={pan}>
        <BottomTabBar {...props} />
      </GestureDetector>
    </PillContext.Provider>
  );
}

/**
 * Web only. The tabs are links there, so a mouse drag starts the browser's
 * link drag (which cancels the pan) and the release clicks the tab it
 * started on (which undoes the switch). Native cancels the tab's press when
 * the pan takes over; this does the same for web. Returns the setter the
 * pan calls as it starts and ends.
 */
function useWebDragGuard(): (on: boolean) => void {
  const active = useRef(false);
  const until = useRef(0);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onDragStart = (e: Event) => {
      if (e.target instanceof Element && e.target.closest('a[role="tab"]')) e.preventDefault();
    };
    const onClick = (e: Event) => {
      if (active.current || Date.now() < until.current) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener('dragstart', onDragStart, true);
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('dragstart', onDragStart, true);
      document.removeEventListener('click', onClick, true);
    };
  }, []);
  return useCallback((on: boolean) => {
    // The click lands just after a drag ends; swallow it too. A plain tap
    // also ends the pan (it never started), and its click must go through.
    if (!on && active.current) until.current = Date.now() + 250;
    active.current = on;
  }, []);
}

/**
 * The pill itself, drawn in the bar's background layer: behind the icons,
 * and untouchable, so taps go straight to the tabs. Renders nothing outside
 * `GlassTabBar`.
 */
export function TabPill() {
  const pill = useContext(PillContext);
  const c = useColors();
  const dark = useResolvedAppearance() === 'dark';
  const reduceMotion = useReducedMotion();
  const onLayout = (e: LayoutChangeEvent) => pill?.onWidth(e.nativeEvent.layout.width);

  // One style for the pill: two styles that both set `transform` overwrite each other.
  const body = useAnimatedStyle(() => {
    if (!pill) return {};
    const l = pill.left.get();
    const w = Math.max(0, pill.right.get() - l);
    const stretch = reduceMotion ? 0 : Math.max(0, Math.min(1, (w - pill.rest.get()) / pill.rest.get()));
    // Thins a touch as it stretches, like a drop pulled along a surface.
    return { width: w, transform: [{ translateX: l }, { scaleY: 1 - stretch * 0.1 }] };
  });

  // Stretch: how far past its resting width, 0 at rest.
  const sheen = useAnimatedStyle(() => {
    if (!pill || reduceMotion) return { opacity: 0.7 };
    const w = pill.right.get() - pill.left.get();
    const stretch = Math.max(0, Math.min(1, (w - pill.rest.get()) / pill.rest.get()));
    return {
      // Light slides against the travel and brightens while the glass moves.
      opacity: 0.7 + stretch * 0.3,
      transform: [{ translateX: -pill.dir.get() * stretch * 14 }, { scaleX: 1 + stretch * 0.4 }],
    };
  });

  if (!pill) return null;
  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} pointerEvents="none">
      <Animated.View
        style={[
          styles.pill,
          {
            backgroundColor: withAlpha(c.raised, dark ? 0.9 : 0.75),
            borderColor: withAlpha(c.fg, dark ? 0.1 : 0.07),
          },
          body,
        ]}
      >
        <Animated.View
          style={[styles.sheen, { backgroundColor: withAlpha('#FFFFFF', dark ? 0.07 : 0.55) }, sheen]}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    left: 0,
    // Centred in the tab row (this layer starts under the 1 pt hairline): below the top padding, above the bottom padding and home indicator.
    top: TAB_BAR_PAD_TOP - 1 + (TAB_BAR_BODY - TAB_BAR_PAD_TOP - TAB_BAR_PAD_BOTTOM - PILL_HEIGHT) / 2,
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  sheen: {
    position: 'absolute',
    top: 2,
    left: '18%',
    right: '18%',
    height: PILL_HEIGHT * 0.42,
    borderRadius: PILL_HEIGHT,
  },
});
