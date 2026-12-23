import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { KeyboardDismissRoot } from '@/components/keyboard/KeyboardDismissRoot';
import { HideFromFeedRow } from '@/components/log/HideFromFeedRow';
import { HikeDetailsFields } from '@/components/log/HikeDetailsFields';
import { HikeNotesField } from '@/components/log/HikeNotesField';
import { HikePhotosField } from '@/components/log/HikePhotosField';
import { ShareHikeSheet } from '@/components/share/ShareHikeSheet';
import { useColors } from '@/hooks/useColors';
import { useHikeDetailsForm } from '@/hooks/useHikeDetailsForm';
import { useScreenshotShare } from '@/hooks/useScreenshotShare';
import { pushLog, setHikeHidden } from '@/lib/remoteSync';
import { useTrailCache } from '@/stores/trailCache';
import { fonts } from '@/theme/tokens';

/**
 * Opened from a hike in Log history: photos, notes, terrain and conditions, who
 * you hiked with, gear, and whether it shows in the feed. Saves onto the hike
 * and syncs (tagged people are notified once it's posted).
 */
export function HikeDetailsSheet({ logId, onClose }: { logId: string | null; onClose: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const form = useHikeDetailsForm(logId);
  const { log, hidden } = form;
  const [sharing, setSharing] = useState(false);
  // A screenshot of your hike is a try at sharing it.
  useScreenshotShare(logId !== null && log !== null && !sharing, () => setSharing(true));

  const save = () => {
    if (log) {
      const patch = { ...form.patch(), photos: form.takePhotos() };
      useTrailCache.getState().updateLog(log.id, patch);
      if (hidden !== (log.hidden === true)) void setHikeHidden(log.id, hidden);
      else void pushLog({ ...log, ...patch });
    }
    onClose();
  };

  return (
    <Modal visible={logId != null && log != null} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardDismissRoot>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <View
          style={{
            maxHeight: '88%',
            backgroundColor: c.bg,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingTop: 18,
            paddingBottom: insets.bottom + 12,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 }}>
            <Text style={{ flex: 1, color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 24, lineHeight: 28 }} accessibilityRole="header">
              Hike details
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close without saving" onPress={onClose} hitSlop={10}>
              <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 15 }}>Cancel</Text>
            </Pressable>
          </View>
          <Text style={{ paddingHorizontal: 20, marginTop: 4, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>
            Shows on your post.
          </Text>
          <ScrollView style={{ marginTop: 8 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12 }} keyboardShouldPersistTaps="handled">
            <ShareRow onPress={() => setSharing(true)} />
            <View style={{ paddingTop: 12, paddingBottom: 14, gap: 12 }}>
              <HikePhotosField photos={form.photos} onChange={form.changePhotos} large />
              <HikeNotesField value={form.notes} onChange={form.setNotes} />
            </View>
            <HikeDetailsFields value={form.value} onChange={form.setValue} />
            <HideFromFeedRow hidden={hidden} onChange={form.setHidden} />
          </ScrollView>
          <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Save hike details" onPress={save}>
              <View style={{ height: 54, borderRadius: 18, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 16 }}>Save</Text>
              </View>
            </Pressable>
          </View>
        </View>
      </View>
      </KeyboardDismissRoot>
      <ShareHikeSheet logId={sharing ? logId : null} onClose={() => setSharing(false)} />
    </Modal>
  );
}

/** Opens the poster. A sliver of the alpenglow so it reads as the card. */
function ShareRow({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Share your hike as a poster"
      onPress={onPress}
    >
      {/* Layout on a plain View: NativeWind drops function styles on Pressable on iOS. */}
      <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 14, borderRadius: 18, backgroundColor: '#15161B' }}>
      <View style={{ borderRadius: 8, overflow: 'hidden' }}>
      <Svg width={40} height={56} viewBox="0 0 40 56">
        <Defs>
          <LinearGradient id="mini" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#F7CF9E" />
            <Stop offset="0.35" stopColor="#ECA273" />
            <Stop offset="0.6" stopColor="#BD6A5C" />
            <Stop offset="1" stopColor="#5B3443" />
          </LinearGradient>
        </Defs>
        <Rect width={40} height={56} fill="url(#mini)" />
        <Path d="M0 44 C8 42 14 36 20 30 S30 22 40 24 V56 H0 Z" fill="#121318" />
        <Path d="M0 44 C8 42 14 36 20 30 S30 22 40 24" stroke="#EDE6D6" strokeWidth={1.6} fill="none" />
      </Svg>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: '#F4F1EA', fontFamily: fonts.uiSemibold, fontSize: 15 }}>Share your hike</Text>
        <Text style={{ color: '#A3A69E', fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>A poster sized for your story</Text>
      </View>
      <ChevronRight size={18} strokeWidth={2} color="#A3A69E" />
      </View>
    </Pressable>
  );
}
