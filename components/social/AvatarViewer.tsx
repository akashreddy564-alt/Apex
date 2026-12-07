import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { Modal, Pressable, Text, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, ZoomIn, useReducedMotion } from 'react-native-reanimated';

import { photoFor } from '@/lib/avatar';
import { fonts } from '@/theme/tokens';

/**
 * A profile photo, big, over a blurred page (Instagram's tap-to-view). Tap
 * anywhere to close.
 */
export function AvatarViewer({
  visible,
  path,
  name,
  onClose,
}: {
  visible: boolean;
  path: string | null | undefined;
  name: string;
  onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const url = photoFor(path ?? null);
  const size = Math.min(width - 64, 320);
  if (!url) return null;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Close ${name}’s photo`}
        onPress={onClose}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
      >
        <BlurView intensity={40} tint="dark" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
        <Animated.View
          entering={reduceMotion ? FadeIn.duration(120) : ZoomIn.springify().damping(16).stiffness(220)}
          style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#222' }}
        >
          <Image source={{ uri: url }} style={{ width: size, height: size }} contentFit="cover" cachePolicy="memory-disk" />
        </Animated.View>
        <Text style={{ marginTop: 18, color: '#F4F1EA', fontFamily: fonts.uiSemibold, fontSize: 17 }}>{name}</Text>
      </Pressable>
    </Modal>
  );
}
