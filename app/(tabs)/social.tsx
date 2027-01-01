import { useRouter, useScrollToTop } from 'expo-router';
import { useRef, useState } from 'react';
import { UserPlus } from 'lucide-react-native';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/components/motion';
import { TopoHeader } from '@/components/motion/TopoHeader';
import { withAlpha } from '@/theme/color';

import { ClubsSection } from '@/components/clubs/ClubsSection';
import { GroupsSection } from '@/components/groups/GroupsSection';
import { FriendsBoard } from '@/components/social/FriendsBoard';
import { OrganizationsSection } from '@/components/social/OrganizationsSection';
import { PeopleYouMayKnow } from '@/components/social/PeopleYouMayKnow';
import { InviteBar } from '@/components/social/InviteBar';
import type { Profile } from '@/lib/profile';
import { Avatar } from '@/components/social/Avatar';
import { SignInGate } from '@/components/social/SignInGate';
import { ChallengesCard } from '@/components/home/ChallengesCard';
import { useMyClubs } from '@/hooks/useClubs';
import { useColors } from '@/hooks/useColors';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { useAvatarPaths } from '@/hooks/useAvatarPaths';
import { useMyFollowing } from '@/hooks/useFollows';
import { displayXL, fonts, tabletColumn } from '@/theme/tokens';

const TILE = 66;
const RING = 2.5;

type Tab = 'board' | 'challenges' | 'groups' | 'clubs' | 'orgs';
const TABS: { value: Tab; label: string }[] = [
  { value: 'board', label: 'Leaderboard' },
  { value: 'challenges', label: 'Challenges' },
  { value: 'groups', label: 'Groups' },
  { value: 'clubs', label: 'Clubs' },
  { value: 'orgs', label: 'School & work' },
];

/** Section title with an optional action on the right, the same everywhere on Social. */
function SectionHead({ title, count, action, onAction }: { title: string; count?: number; action?: string; onAction?: () => void }) {
  const c = useColors();
  return (
    <View className="mx-4 flex-row items-baseline justify-between">
      <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 20 }}>
        {title}
        {count ? <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 15 }}>{`  ${count}`}</Text> : null}
      </Text>
      {action && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={10}>
          <Text style={{ color: c.accent, fontFamily: fonts.uiSemibold, fontSize: 14 }}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Pill tabs (Strava-style) that split Social into one thing at a time instead of a long stack. */
function Pills({ value, onChange, clubs }: { value: Tab; onChange: (tab: Tab) => void; clubs: boolean }) {
  const c = useColors();
  return (
    <ScrollView
      horizontal
      scrollsToTop={false}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
    >
      {TABS.filter((tab) => clubs || tab.value !== 'clubs').map((tab) => {
        const on = tab.value === value;
        return (
          <Pressable
            key={tab.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              haptics.select();
              onChange(tab.value);
            }}
            style={{
              height: 36,
              paddingHorizontal: 16,
              borderRadius: 18,
              justifyContent: 'center',
              backgroundColor: on ? c.fg : c.surface,
              borderWidth: 1,
              borderColor: on ? c.fg : c.raised,
            }}
          >
            <Text style={{ color: on ? c.bg : c.fg2, fontFamily: fonts.uiSemibold, fontSize: 14 }}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/**
 * Social, laid out like the apps people know: the people you follow as an
 * Instagram-style row up top, suggestions under it, then one tab at a time
 * (leaderboard, challenges, groups, school and work) instead of a long stack.
 */
function FriendsSection({ profile }: { profile: Profile }) {
  const c = useColors();
  const router = useRouter();
  const { people, loading } = useMyFollowing();
  const photos = useAvatarPaths(people.map((p) => p.id));
  const [picked, setTab] = useState<Tab>('board');
  // No clubs pill until the server says they're on.
  const clubs = useMyClubs().data ?? null;
  const tab = picked === 'clubs' && !clubs ? 'board' : picked;

  return (
    <View>
      {/* Invites, where there's room: a glass bar toward the next reward. */}
      <InviteBar profile={profile} />

      <View className="mt-6">
        <SectionHead title="Following" count={people.length} action="Find hikers" onAction={() => router.push('/add-friends')} />
      </View>

      <ScrollView
        horizontal
        // Only the page scroller answers a tap on the status bar.
        scrollsToTop={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 14, paddingTop: 14 }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Find hikers to follow"
          onPress={() => router.push('/add-friends')}
          className="items-center active:opacity-80"
          style={{ width: TILE + RING * 2 + 4 }}
        >
          <View
            style={{
              width: TILE + RING * 2 + 4,
              height: TILE + RING * 2 + 4,
              borderRadius: (TILE + RING * 2 + 4) / 2,
              backgroundColor: c.surface,
              borderWidth: 1,
              borderColor: c.raised,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <UserPlus size={24} strokeWidth={1.7} color={c.fg} />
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
              style={{ width: TILE + RING * 2 + 4 }}
            >
              {/* The ring, like a story: the trail colours around their photo. */}
              <View style={{ padding: RING, borderRadius: 999, backgroundColor: c.accent }}>
                <View style={{ padding: 2, borderRadius: 999, backgroundColor: c.bg }}>
                  <Avatar name={name} size={TILE} path={photos.get(person.id)} />
                </View>
              </View>
              <Text numberOfLines={1} style={{ color: c.fg, fontFamily: fonts.uiMedium, fontSize: 12, marginTop: 6 }}>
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

      {/* Instagram's "Suggested for you": invites, follows, groups, then popular hikers (054). */}
      <PeopleYouMayKnow />

      <View className="mt-8" style={{ borderTopWidth: 1, borderTopColor: c.raised, paddingTop: 16 }}>
        <Pills value={tab} onChange={setTab} clubs={clubs !== null} />
      </View>

      <Animated.View key={tab} entering={FadeIn.duration(180)}>
        {tab === 'board' ? (
          people.length > 0 ? (
            <FriendsBoard />
          ) : (
            <Text className="mx-4 mt-6" style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 }}>
              Follow a few hikers and you’ll see whose trails rank highest and who climbed the most this week.
            </Text>
          )
        ) : null}
        {tab === 'challenges' ? <ChallengesCard defaultOpen /> : null}
        {tab === 'groups' ? <GroupsSection /> : null}
        {tab === 'clubs' && clubs ? <ClubsSection mine={clubs} /> : null}
        {tab === 'orgs' ? <OrganizationsSection /> : null}
      </Animated.View>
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
        {(profile) => <FriendsSection profile={profile} />}
      </SignInGate>
    </Animated.ScrollView>
  );
}
