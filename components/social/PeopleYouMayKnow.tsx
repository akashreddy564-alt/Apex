import { useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { Avatar } from '@/components/social/Avatar';
import { FollowButton } from '@/components/social/FollowButton';
import { useColors } from '@/hooks/useColors';
import { useMyFollowing } from '@/hooks/useFollows';
import { usePeopleYouMayKnow } from '@/hooks/usePeopleYouMayKnow';
import { suggestionReason } from '@/lib/peopleYouMayKnowRules';
import { fonts } from '@/theme/tokens';

const CARD = 148;

/** Beli-style suggestions: people your follows follow, and people who follow you. Hidden when there are none. */
export function PeopleYouMayKnow() {
  const c = useColors();
  const router = useRouter();
  const { people, dismiss } = usePeopleYouMayKnow();
  const { ids } = useMyFollowing();
  if (people.length === 0) return null;

  return (
    <Animated.View entering={FadeIn.duration(260)}>
      <Text className="mx-4 mt-8" style={{ color: c.fg, fontFamily: fonts.display, fontSize: 20 }}>
        People you may know
      </Text>
      <ScrollView
        horizontal
        scrollsToTop={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingTop: 12 }}
      >
        {people.map((p) => (
          <Animated.View
            key={p.id}
            layout={LinearTransition.duration(220)}
            style={{
              width: CARD,
              borderRadius: 16,
              backgroundColor: c.surface,
              borderWidth: 1,
              borderColor: c.raised,
              paddingHorizontal: 10,
              paddingTop: 16,
              paddingBottom: 12,
              alignItems: 'center',
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Hide ${p.displayName}`}
              onPress={() => dismiss(p.id)}
              hitSlop={10}
              style={{ position: 'absolute', top: 8, right: 8 }}
            >
              <X size={15} strokeWidth={2} color={c.fgMuted} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={p.displayName}
              onPress={() => router.push({ pathname: '/friend/[id]', params: { id: p.id } })}
              className="items-center active:opacity-80"
              style={{ width: '100%' }}
            >
              <Avatar name={p.displayName} size={64} path={p.avatarPath} />
              <Text
                numberOfLines={1}
                style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 14, marginTop: 10 }}
              >
                {p.displayName}
              </Text>
              <Text numberOfLines={1} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 12, marginTop: 2 }}>
                @{p.username}
              </Text>
              <Text
                numberOfLines={2}
                style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 12, lineHeight: 16, marginTop: 6, textAlign: 'center', minHeight: 32 }}
              >
                {suggestionReason(p)}
              </Text>
            </Pressable>
            <View style={{ marginTop: 10 }}>
              <FollowButton personId={p.id} name={p.displayName} following={ids.has(p.id)} compact />
            </View>
          </Animated.View>
        ))}
      </ScrollView>
    </Animated.View>
  );
}
