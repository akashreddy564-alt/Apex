import { X } from 'lucide-react-native';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HikeShareView, SHARE_BG, useHikePoster } from '@/components/share/HikeShareView';
import { fonts } from '@/theme/tokens';

/** Full screen and always dark: the poster for one hike, and Share. */
export function ShareHikeSheet({ logId, onClose }: { logId: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const ready = useHikePoster(logId) !== null;

  return (
    <Modal visible={logId != null && ready} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: SHARE_BG, paddingTop: insets.top + 8 }}>
        {logId ? (
          <HikeShareView
            logId={logId}
            header={
              <View style={{ height: 44, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text accessibilityRole="header" style={{ color: '#F4F1EA', fontFamily: fonts.uiSemibold, fontSize: 17 }}>
                  Share your hike
                </Text>
                {/* Layout on plain Views: NativeWind drops function styles on Pressable on iOS, which left Share invisible. */}
                <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={6}>
                  <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#252A27', alignItems: 'center', justifyContent: 'center' }}>
                    <X size={18} strokeWidth={2.2} color="#F4F1EA" />
                  </View>
                </Pressable>
              </View>
            }
          />
        ) : null}
      </View>
    </Modal>
  );
}
