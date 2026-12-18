import { useEffect } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { withAlpha } from '@/theme/color';
import { palettes } from '@/theme/tokens';

import { Confetti } from './Confetti';
import { ResultsCard, type ResultsCardProps } from './ResultsCard';

// The word colors, always in their dark-theme versions: they fly over a dimmed screen, where the light theme's look muddy.
const { climb, distance, streak, fine, disliked, accent } = palettes.dark;
const CONFETTI_COLORS = [climb, distance, streak, fine, disliked, accent];

/** The results card springing up behind the first of the confetti. */
function Arrival(card: ResultsCardProps) {
  const reduceMotion = useReducedMotion();
  const rise = useSharedValue(reduceMotion ? 1 : 0);
  const fade = useSharedValue(0);
  useEffect(() => {
    fade.value = withDelay(reduceMotion ? 0 : 140, withTiming(1, { duration: 180 }));
    if (!reduceMotion) rise.value = withDelay(140, withSpring(1, { duration: 520, dampingRatio: 0.72 }));
  }, [fade, reduceMotion, rise]);
  const style = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: (1 - rise.value) * 64 }, { scale: 0.92 + 0.08 * rise.value }],
  }));
  return (
    <Animated.View style={[{ width: '100%', maxWidth: 400, alignSelf: 'center' }, style]}>
      <ResultsCard {...card} arriving />
    </Animated.View>
  );
}

/** The moment Switchback is solved: confetti up from the bottom and your results over the board. */
export function Celebration({ visible, ...card }: ResultsCardProps & { visible: boolean; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={card.onDone}>
      <View style={{ flex: 1, backgroundColor: withAlpha(palettes.dark.bg, 0.6) }}>
        {/* Scrolls only when large text makes the card taller than the screen. */}
        <ScrollView
          alwaysBounceVertical={false}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }}
        >
          <Arrival {...card} />
        </ScrollView>
        {reduceMotion ? null : <Confetti colors={CONFETTI_COLORS} />}
      </View>
    </Modal>
  );
}
