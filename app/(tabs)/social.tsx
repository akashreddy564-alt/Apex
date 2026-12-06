import { useRouter, useScrollToTop } from 'expo-router';
import { useRef } from 'react';
import { ChevronRight, UserPlus } from 'lucide-react-native';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TopoHeader } from '@/components/motion/TopoHeader';
import { withAlpha } from '@/theme/color';

import { GroupsSection } from '@/components/groups/GroupsSection';
import { FriendsBoard } from '@/components/social/FriendsBoard';
import { OrganizationsSection } from '@/components/social/OrganizationsSection';
import { Avatar } from '@/components/social/Avatar';
import { SecondaryButton } from '@/components/social/Buttons';
import { SignInGate } from '@/components/social/SignInGate';
import { ChallengesCard } from '@/components/home/ChallengesCard';
import { useColors } from '@/hooks/useColors';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { useFriendships } from '@/hooks/useFriends';
import { displayXL, fonts, tabletColumn } from '@/theme/tokens';

const TILE = 64;

function FriendsSection() {
  const c = useColors();
  const router = useRouter();
  const { friends, incoming, loading, error, refetch } = useFriendships();

  return (
    <View>

      {incoming.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/friend-requests')}
          className="mx-4 mt-5 flex-row items-center justify-between rounded-2xl px-4 py-3 active:opacity-85"
          style={{ backgroundColor: c.fg }}
        >
          <Text style={{ color: c.bg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>
            {incoming.length === 1
              ? `${incoming[0].display_name} wants to be friends`
              : `${incoming.length} friend requests`}
          </Text>
          <ChevronRight size={18} strokeWidth={1.8} color={c.bg} />
        </Pressable>
      ) : null}

      <View className="mx-4 mt-7 flex-row items-baseline justify-between">
        <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 18 }}>Friends</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push('/friend-requests')} hitSlop={10}>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 13 }}>Requests</Text>
        </Pressable>
      </View>

      {error ? (
        <View className="mx-4 mt-3 gap-2">
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>{error}</Text>
          <SecondaryButton compact label="Try again" onPress={() => void refetch()} />
        </View>
      ) : (
        <ScrollView
          horizontal
          // Only the page scroller answers a tap on the status bar.
          scrollsToTop={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 14, paddingTop: 12 }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add friends"
            onPress={() => router.push('/add-friends')}
            className="items-center active:opacity-80"
            style={{ width: TILE }}
          >
            <View
              className="items-center justify-center border border-dashed border-border-strong"
              style={{ width: TILE, height: TILE, borderRadius: TILE / 2 }}
            >
              <UserPlus size={22} strokeWidth={1.6} color={c.fg2} />
            </View>
            <Text numberOfLines={1} style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 12, marginTop: 6 }}>
              Add
            </Text>
          </Pressable>
          {friends.map((friend) => (
            <Pressable
              key={friend.id}
              accessibilityRole="button"
              accessibilityLabel={friend.display_name}
              onPress={() => router.push({ pathname: '/friend/[id]', params: { id: friend.id } })}
              className="items-center active:opacity-80"
              style={{ width: TILE }}
            >
              <Avatar name={friend.display_name} size={TILE} />
              <Text numberOfLines={1} style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 12, marginTop: 6 }}>
                {friend.display_name.split(/\s+/)[0]}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {!loading && !error && friends.length === 0 ? (
        <Text className="mx-4 mt-4" style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 }}>
          Add the people you hike with. You’ll see their hikes on Home and they’ll see yours.
        </Text>
      ) : null}

      {/* School and work up top: it's what makes Social yours. */}
      <OrganizationsSection />
      {/* This month's challenges, under school and work: join them, race friends, earn the trophies. */}
      <ChallengesCard />
      {friends.length > 0 ? <FriendsBoard /> : null}
      <GroupsSection />
    </View>
  );
}

export default function SocialScreen() {
  const insets = useSafeAreaInsets();
  const tabInset = useTabBarInset();
  const c = useColors();
  const scroll = useRef<ScrollView>(null);
  useScrollToTop(scroll);
  const { width } = useWindowDimensions();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  return (
    <Animated.ScrollView
      ref={scroll}
      onScroll={onScroll}
      scrollEventThrottle={16}
      className="flex-1 bg-bg"
      contentContainerStyle={[tabletColumn, { paddingTop: insets.top + 12, paddingBottom: tabInset + 32 }]}
    >
      <TopoHeader seed="social" width={width} height={300} top={-(insets.top + 12)} scrollY={scrollY} color={withAlpha(c.climb, 0.28)} />
      <Text className="px-4" maxFontSizeMultiplier={1.3} style={{ ...displayXL, color: c.fg }}>
        Social
      </Text>
      <SignInGate why="add friends and join groups">
        {() => <FriendsSection />}
      </SignInGate>
    </Animated.ScrollView>
  );
}
