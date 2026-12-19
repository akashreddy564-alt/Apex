import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react-native';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PersonRow } from '@/components/social/PersonRow';
import { Skeleton } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { fetchPostLikers } from '@/lib/feed';
import { fonts } from '@/theme/tokens';

/** Everyone who liked a post. Tap a person to open their page. */
export function LikersSheet({ postId, onClose }: { postId: string | null; onClose: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const likers = useQuery({
    queryKey: ['post-likers', postId],
    enabled: Boolean(postId),
    queryFn: () => fetchPostLikers(postId!),
  });
  return (
    <Modal visible={postId != null} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.3)' }} />
        <View style={{ maxHeight: '70%', backgroundColor: c.bg, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 14, paddingBottom: Math.max(insets.bottom, 16) }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginBottom: 6 }}>
            <Text accessibilityRole="header" style={{ flex: 1, color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 20 }}>Likes</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={10}>
              <X size={20} strokeWidth={1.75} color={c.fgMuted} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20 }}>
            {likers.isLoading ? <Skeleton shape="row" count={3} /> : null}
            {likers.error ? <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>Couldn’t load likes. Try again in a moment.</Text> : null}
            {likers.data?.length === 0 ? <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>No likes yet.</Text> : null}
            {(likers.data ?? []).map((person) => (
              <PersonRow key={person.id} person={person} onOpen={onClose} />
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
