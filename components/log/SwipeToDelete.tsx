import { useRef, type ReactNode } from 'react';
import { Alert, Platform, Pressable, Text } from 'react-native';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Trash2 } from 'lucide-react-native';

import { haptics } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

const ACTION_W = 84;

/**
 * A row you swipe left to reveal Delete. Delete asks once, since a hike
 * can't come back; Cancel closes the row.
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
  const row = useRef<SwipeableMethods>(null);

  const confirm = () => {
    haptics.tapMedium();
    if (Platform.OS === 'web') {
      // RN web has no Alert.
      if (globalThis.confirm?.(message ? `${title}\n\n${message}` : title)) onDelete();
      else row.current?.close();
      return;
    }
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => row.current?.close() },
      { text: 'Delete', style: 'destructive', onPress: onDelete },
    ]);
  };

  return (
    <ReanimatedSwipeable
      ref={row}
      friction={1.6}
      rightThreshold={ACTION_W / 2}
      overshootRight={false}
      onSwipeableWillOpen={() => haptics.select()}
      renderRightActions={() => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete"
          onPress={confirm}
          style={{ width: ACTION_W, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: c.disliked, borderRadius: 12, marginVertical: 6, marginLeft: 8 }}
        >
          <Trash2 size={18} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontFamily: fonts.uiSemibold, fontSize: 12 }}>Delete</Text>
        </Pressable>
      )}
    >
      {children}
    </ReanimatedSwipeable>
  );
}
