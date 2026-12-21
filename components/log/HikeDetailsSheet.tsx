import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HikeDetailsFields, type HikeDetails } from '@/components/log/HikeDetailsFields';
import { HikePhotosField } from '@/components/log/HikePhotosField';
import { useColors } from '@/hooks/useColors';
import { splitChips } from '@/lib/hikeDetails';
import { pushLog, setHikeHidden } from '@/lib/remoteSync';
import { useTrailCache } from '@/stores/trailCache';
import { fonts } from '@/theme/tokens';
import { KeyboardDismissRoot } from '@/components/keyboard/KeyboardDismissRoot';
import { ShareHikeSheet } from '@/components/share/ShareHikeSheet';
import { ChevronRight } from 'lucide-react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

const EMPTY: HikeDetails = { chips: [], gear: [], companions: [] };

/**
 * After a recorded hike is ranked, or from a hike in Log history: photos,
 * terrain and conditions, who you hiked with, gear, and whether it shows in
 * the feed. All optional; Skip closes it. Saves onto the hike and
 * syncs (tagged people are notified once it's posted).
 */
export function HikeDetailsSheet({ logId, onClose }: { logId: string | null; onClose: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const log = useTrailCache((s) => (logId ? s.logs.find((l) => l.id === logId) ?? null : null));
  const [value, setValue] = useState<HikeDetails>(EMPTY);
  const [photos, setPhotos] = useState<string[]>([]);
  const [hidden, setHidden] = useState(false);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!log) return;
    setValue({
      chips: [...(log.terrain ?? []), ...(log.conditions ?? [])],
      gear: log.gear ?? [],
      companions: log.companions ?? [],
    });
    setPhotos(log.photos ?? []);
    setHidden(log.hidden === true);
    // Only when a different hike opens; edits stay local until Save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logId]);

  const save = () => {
    if (log) {
      const { terrain, conditions } = splitChips(value.chips);
      const patch = { terrain, conditions, gear: value.gear, companions: value.companions, photos };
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
            <Pressable accessibilityRole="button" accessibilityLabel="Skip hike details" onPress={onClose} hitSlop={10}>
              <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 15 }}>Skip</Text>
            </Pressable>
          </View>
          <Text style={{ paddingHorizontal: 20, marginTop: 4, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>
            Optional. Shows on your post.
          </Text>
          <ScrollView style={{ marginTop: 8 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12 }} keyboardShouldPersistTaps="handled">
            <ShareRow onPress={() => setSharing(true)} />
            <View style={{ paddingVertical: 10 }}>
              <HikePhotosField photos={photos} onChange={setPhotos} />
            </View>
            <HikeDetailsFields value={value} onChange={setValue} />
            {/* Only the post: streaks, boards and your stats still count the hike. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, marginTop: 6, borderTopWidth: 1, borderTopColor: c.raised }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Hide from feed</Text>
                <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>
                  Friends won’t see a post. It still counts toward your stats.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Hide from feed"
                value={hidden}
                onValueChange={setHidden}
                trackColor={{ true: c.accent, false: c.raised }}
              />
            </View>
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
      style={({ pressed }) => ({
        marginTop: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 10,
        paddingRight: 14,
        borderRadius: 18,
        backgroundColor: '#15161B',
        opacity: pressed ? 0.85 : 1,
      })}
    >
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
    </Pressable>
  );
}
