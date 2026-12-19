import { useRef, type ReactNode } from 'react';
import { Keyboard, TextInput, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';

import { isTap, shouldDismiss, type Rect } from '@/lib/keyboardTap';

type Measurable = { measureInWindow?: (cb: (x: number, y: number, width: number, height: number) => void) => void };

/**
 * Tap anywhere outside the field you're typing in and the keyboard closes.
 * The tap still reaches whatever was under it, and tapping another field
 * just moves typing there. Listens without taking the touch, so scrolling
 * and buttons work as before. A Modal is its own root: wrap its content too.
 */
export function KeyboardDismissRoot({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const start = useRef<{ x: number; y: number; t: number; focused: unknown; rect: Rect | null } | null>(null);

  const onTouchStart = (e: GestureResponderEvent) => {
    const focused = TextInput.State.currentlyFocusedInput?.() ?? null;
    if (!focused) {
      start.current = null;
      return;
    }
    const touch = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, t: Date.now(), focused, rect: null as Rect | null };
    start.current = touch;
    (focused as Measurable).measureInWindow?.((x, y, width, height) => {
      touch.rect = { x, y, width, height };
    });
  };

  const onTouchEnd = (e: GestureResponderEvent) => {
    const began = start.current;
    start.current = null;
    if (!began) return;
    const point = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    if (!isTap(began, { ...point, t: Date.now() })) return;
    // Let a tap on another field take focus first.
    setTimeout(() => {
      const focusedNow = TextInput.State.currentlyFocusedInput?.() ?? null;
      if (shouldDismiss({ focusedAtStart: began.focused, focusedNow, rect: began.rect, point })) Keyboard.dismiss();
    }, 60);
  };

  return (
    <View style={[{ flex: 1 }, style]} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {children}
    </View>
  );
}
