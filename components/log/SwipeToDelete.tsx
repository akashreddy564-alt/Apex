import { useState, type ReactNode } from 'react';
import { ActionSheetIOS, Alert, Platform, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Trash2 } from 'lucide-react-native';

import { haptics } from '@/components/motion';
import { useColors } from '@/hooks/useColors';

/** Past this share of the row's width, letting go asks to delete. */
const TRIGGER = 0.4;
const MIN_TRIGGER = 96;
const BACK = { damping: 22, stiffness: 260, mass: 0.8 };

/**
 * A row you drag left to delete. Red fills in from the right edge under your
 * finger, and its trash grows as you pull. Past the line (with a tick) a
 * release slides the row away and asks Delete or Cancel at once; Cancel
 * springs it back, Delete folds the row shut.
 */
export function SwipeToDelete({
  children,
  title,
  message,
  onDelete,
}: {
  children: ReactNode;
  /** The confirm's title, such as "Delete this hike?". */
  title: string;
  message?: string;
  onDelete: () => void;
}) {
  const c = useColors();
  const width = useSharedValue(0);
  const height = useSharedValue<number | null>(null);
  const x = useSharedValue(0);
  const armed = useSharedValue(false);
  const gone = useSharedValue(0);
  const [busy, setBusy] = useState(false);

  const trigger = () => {
    'worklet';
    return Math.max(MIN_TRIGGER, width.value * TRIGGER);
  };
  const tick = () => haptics.select();

  const restore = () => {
    x.value = withSpring(0, BACK);
    armed.value = false;
    setBusy(false);
  };

  const remove = () => {
    haptics.success();
    gone.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) }, (finished) => {
      if (finished) scheduleOnRN(onDelete);
    });
  };

  const ask = () => {
    setBusy(true);
    haptics.tapMedium();
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title, message, options: ['Delete', 'Cancel'], destructiveButtonIndex: 0, cancelButtonIndex: 1 },
        (index) => (index === 0 ? remove() : restore()),
      );
      return;
    }
    if (Platform.OS === 'web') {
      // RN web has no Alert.
      setTimeout(() => (globalThis.confirm?.(message ? `${title}\n\n${message}` : title) ? remove() : restore()), 220);
      return;
    }
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: restore },
        { text: 'Delete', style: 'destructive', onPress: remove },
      ],
      { cancelable: true, onDismiss: restore },
    );
  };

  const pan = Gesture.Pan()
    .enabled(!busy)
    // Horizontal only: a vertical drag still scrolls the page.
    .activeOffsetX([-12, 12])
    .failOffsetY([-10, 10])
    .onUpdate((e) => {
      // Left only, with a little give if dragged right.
      x.value = e.translationX < 0 ? e.translationX : e.translationX * 0.15;
      const past = -x.value >= trigger();
      if (past !== armed.value) {
        armed.value = past;
        scheduleOnRN(tick);
      }
    })
    .onEnd((e) => {
      if (-x.value >= trigger() || (e.velocityX < -900 && -x.value > 40)) {
        x.value = withTiming(-width.value, { duration: 180, easing: Easing.out(Easing.cubic) });
        scheduleOnRN(ask);
      } else {
        x.value = withSpring(0, BACK);
        armed.value = false;
      }
    });

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const redStyle = useAnimatedStyle(() => ({ width: Math.max(0, -x.value) }));
  const iconStyle = useAnimatedStyle(() => {
    const pull = Math.max(0, -x.value);
    const t = trigger();
    return {
      opacity: interpolate(pull, [12, 48], [0, 1], 'clamp'),
      transform: [{ scale: withSpring(pull >= t ? 1.2 : interpolate(pull, [12, t], [0.6, 1], 'clamp'), BACK) }],
    };
  });
  // Height is only pinned while folding shut, so the row can still grow (photos loading).
  const shellStyle = useAnimatedStyle(() =>
    gone.value === 0 || height.value == null
      ? {}
      : { height: height.value * (1 - gone.value), opacity: 1 - gone.value },
  );

  return (
    <Animated.View
      style={[{ overflow: 'hidden' }, shellStyle]}
      onLayout={(e) => {
        width.value = e.nativeEvent.layout.width;
        if (gone.value === 0) height.value = e.nativeEvent.layout.height;
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', top: 0, bottom: 0, right: 0, backgroundColor: c.disliked, borderRadius: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
          redStyle,
        ]}
      >
        <Animated.View style={iconStyle}>
          <Trash2 size={20} color="#FFFFFF" />
        </Animated.View>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={rowStyle} accessibilityActions={[{ name: 'delete', label: 'Delete' }]} onAccessibilityAction={(e) => e.nativeEvent.actionName === 'delete' && ask()}>
          {children}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}
