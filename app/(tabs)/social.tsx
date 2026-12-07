import { useRouter, useScrollToTop } from 'expo-router';
import { useRef } from 'react';
import { UserPlus } from 'lucide-react-native';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TopoHeader } from '@/components/motion/TopoHeader';
import { withAlpha } from '@/theme/color';

import { GroupsSection } from '@/components/groups/GroupsSection';
import { FriendsBoard } from '@/components/social/FriendsBoard';
import { OrganizationsSection } from '@/components/social/OrganizationsSection';
import { PeopleYouMayKnow } from '@/components/social/PeopleYouMayKnow';
import { Avatar } from '@/components/social/Avatar';
import { SignInGate } from '@/components/social/SignInGate';
import { ChallengesCard } from '@/components/home/ChallengesCard';
import { useColors } from '@/hooks/useColors';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { useAvatarPaths } from '@/hooks/useAvatarPaths';
import { useMyFollowing } from '@/hooks/useFollows';
import { displayXL, fonts, tabletColumn } from '@/theme/tokens';

const TILE = 64;

/** The people you follow, as tiles: their hikes and lists are what fill Home. */
function FriendsSection() {
  const c = useColors();
  const router = useRouter();
  const { people, loading } = useMyFollowing();
  const photos = useAvatarPaths(people.map((p) => p.id));

  return (
    <View>
      <View className="mx-4 mt-7 flex-row items-baseline justify-between">
        <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 18 }}>Following</Text>
        <Pressable accessibilityRole="button" onPress={() => router.push('/add-friends')} hitSlop={10}>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 13 }}>Find hikers</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        // Only the page scroller answers a tap on the status bar.
        scrollsToTop={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 14, paddingTop: 12 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Find hikers to follow"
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
            Find
          </Text>
        </Pressable>
        {people.map((person) => {
          const name = person.displayName || person.username;
          return (
            <Pressable
              key={person.id}
              accessibilityRole="button"
              accessibilityLabel={name}
              onPress={() => router.push({ pathname: '/friend/[id]', params: { id: person.id } })}
              className="items-center active:opacity-80"
              style={{ width: TILE }}
            >
              <Avatar name={name} size={TILE} path={photos.get(person.id)} />
              <Text numberOfLines={1} style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 12, marginTop: 6 }}>
                {name.split(/\s+/)[0]}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {!loading && people.length === 0 ? (
        <Text className="mx-4 mt-4" style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 }}>
          Follow the people you hike with. Their hikes and ranked lists show up on Home.
        </Text>
      ) : null}

      {/* Beli-style: people your follows follow, and people who follow you. */}
      <PeopleYouMayKnow />

      {/* School and work up top: it's what makes Social yours. */}
      <OrganizationsSection />
      {/* This month's challenges, under school and work: join them, race the people you follow, earn the trophies. */}
      <ChallengesCard />
      {people.length > 0 ? <FriendsBoard /> : null}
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
      <SignInGate why="follow hikers and join groups">
        {() => <FriendsSection />}
      </SignInGate>
    </Animated.ScrollView>
  );
}
