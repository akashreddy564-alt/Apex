import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { CONFETTI_SECONDS, confettiAt, confettiPieces, type ConfettiPiece } from '@/lib/trailwords/confetti';

function Piece({ piece, clock, color, width, height }: { piece: ConfettiPiece; clock: SharedValue<number>; color: string; width: number; height: number }) {
  const moving = useAnimatedStyle(() => {
    const at = confettiAt(piece, clock.value);
    return {
      opacity: at.opacity,
      transform: [
        { translateX: at.x * width },
        { translateY: -at.y * height },
        { rotate: `${at.turn * 360}deg` },
        // Tumbles edge-on and back, like paper.
        { scaleY: 0.35 + 0.65 * Math.abs(Math.cos(at.turn * 5 + piece.phase)) },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: -piece.size / 2,
          bottom: 0,
          width: piece.size,
          height: piece.round ? piece.size : piece.size * 1.5,
          borderRadius: piece.round ? piece.size / 2 : 2,
          backgroundColor: color,
        },
        moving,
      ]}
    />
  );
}

/** One burst of confetti up from the bottom of the screen. Decorative; skip it under Reduce Motion. */
export function Confetti({ colors }: { colors: readonly string[] }) {
  const { width, height } = useWindowDimensions();
  const [pieces] = useState(() => confettiPieces(Math.random));
  const [over, setOver] = useState(false);
  const clock = useSharedValue(0);

  useEffect(() => {
    clock.value = withTiming(CONFETTI_SECONDS, { duration: CONFETTI_SECONDS * 1000, easing: Easing.linear });
    const timer = setTimeout(() => setOver(true), CONFETTI_SECONDS * 1000 + 100);
    return () => clearTimeout(timer);
  }, [clock]);

  if (over) return null;
  return (
    <View testID="confetti" aria-hidden style={[StyleSheet.absoluteFill, { overflow: 'hidden', pointerEvents: 'none' }]}>
      {pieces.map((piece, i) => (
        <Piece key={i} piece={piece} clock={clock} color={colors[piece.color % colors.length]!} width={width} height={height} />
      ))}
    </View>
  );
}
