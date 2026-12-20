import { X } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { shareCardImage } from '@/components/daily/shareCardImage';
import { HikePoster, POSTER_H, POSTER_W } from '@/components/share/HikePoster';
import { posterFacts, ridgeHeights } from '@/lib/shareHike';
import { weeklyStreak } from '@/lib/streak';
import { useTrailCache } from '@/stores/trailCache';
import { fonts } from '@/theme/tokens';

const BG = '#0C0E0D';

/** Full screen and always dark: the poster for one hike, and Share. */
export function ShareHikeSheet({ logId, onClose }: { logId: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const reduce = useReducedMotion();
  const log = useTrailCache((st) => (logId ? st.logs.find((l) => l.id === logId) ?? null : null));
  const trail = useTrailCache((st) => (log ? st.trails.find((t) => t.id === log.trail_id) ?? null : null));
  const logs = useTrailCache((st) => st.logs);
  const poster = useRef<View>(null);
  const [note, setNote] = useState<string | null>(null);

  const facts = useMemo(() => {
    if (!log || !trail) return null;
    const upTo = logs.filter((l) => !l.date_unknown && l.created_at <= log.created_at).map((l) => l.created_at);
    const streak = log.date_unknown ? 0 : weeklyStreak(upTo, new Date(log.created_at)).weeks;
    return { facts: posterFacts(log, trail, streak), heights: ridgeHeights(log, trail) };
  }, [log, trail, logs]);

  const room = screenH - insets.top - insets.bottom - 44 - 16 - 54 - 48;
  const width = Math.min(screenW - 32, (room * POSTER_W) / POSTER_H, 420);

  const share = async () => {
    if (!facts) return;
    const { hero, title } = facts.facts;
    const words = `${title.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase())}: ${hero.value.toLowerCase()} ${hero.label}. On Apex.`;
    const outcome = await shareCardImage(poster, words, 'Share your hike');
    setNote(outcome === 'copied' ? 'Copied to share.' : outcome === 'failed' ? 'Couldn’t share. Try again.' : null);
  };

  return (
    <Modal visible={logId != null && facts != null} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: BG, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12, paddingHorizontal: 16 }}>
        <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text accessibilityRole="header" style={{ color: '#F4F1EA', fontFamily: fonts.uiSemibold, fontSize: 17 }}>
            Share your hike
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onClose}
            hitSlop={6}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: '#252A27',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <X size={18} strokeWidth={2.2} color="#F4F1EA" />
          </Pressable>
        </View>

        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          {facts ? (
            <Animated.View
              entering={reduce ? undefined : FadeInDown.duration(420).springify().damping(18)}
              style={{ shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 30, shadowOffset: { width: 0, height: 20 } }}
              accessibilityLabel={`${facts.facts.title}, ${facts.facts.hero.value} ${facts.facts.hero.label}`}
            >
              <HikePoster ref={poster} facts={facts.facts} heights={facts.heights} width={width} />
            </Animated.View>
          ) : null}
        </View>

        {note ? (
          <Animated.Text entering={FadeIn} style={{ color: '#A3A69E', fontFamily: fonts.ui, fontSize: 13, textAlign: 'center', marginBottom: 8 }}>
            {note}
          </Animated.Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => void share()}
          style={({ pressed }) => ({
            height: 54,
            borderRadius: 16,
            backgroundColor: '#EDE6D6',
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ scale: pressed ? 0.98 : 1 }],
          })}
        >
          <Text style={{ color: '#0B0B0C', fontFamily: fonts.uiSemibold, fontSize: 16 }}>Share image</Text>
        </Pressable>
      </View>
    </Modal>
  );
}
