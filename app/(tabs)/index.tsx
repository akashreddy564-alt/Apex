import { useFocusEffect, useRouter, useScrollToTop } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, CircleCheck } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, FlatList, Pressable, RefreshControl, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GamePostCard } from '@/components/feed/GamePostCard';
import { PostCard } from '@/components/feed/PostCard';
import { NotificationAsk } from '@/components/habit/NotificationAsk';
import { TrailWordsCard } from '@/components/social/TrailWordsCard';
import { NearbyTrails } from '@/components/home/NearbyTrails';
import { Wordmark } from '@/components/brand/Wordmark';
import { useMyFollowing } from '@/hooks/useFollows';
import { SignInStrip, StartHikeCard } from '@/components/home/StartHikeCard';
import { TastePicks } from '@/components/home/TastePicks';
import { WeekHero } from '@/components/home/WeekHero';
import { HomeSearchBar, HomeSearchButton } from '@/components/search/HomeSearchBar';
import { useSafetyMenu } from '@/components/safety/useSafetyMenu';
import { PrimaryButton, SecondaryButton } from '@/components/social/Buttons';
import { Avatar } from '@/components/social/Avatar';
import { SymbolIcon } from '@/components/SymbolIcon';
import { useColors } from '@/hooks/useColors';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { useFeed, useLike } from '@/hooks/useFeed';
import { useGameLike, useGamePosts } from '@/hooks/useGamePosts';
import { useMyRankedTrails } from '@/hooks/useMyRankedTrails';
import { useUnreadCount } from '@/hooks/useNotifications';
import { useMyProfile } from '@/hooks/useProfile';
import { caughtUpIndex, fetchComments, type FeedPost } from '@/lib/feed';
import { mergeFeed, type FeedItem, type GamePost } from '@/lib/gamePostRules';
import { fonts, tabletColumn } from '@/theme/tokens';
import { riseIn, Skeleton } from '@/components/motion';
import { TopoHeader } from '@/components/motion/TopoHeader';
import { withAlpha } from '@/theme/color';

/** Coming back to Home refetches when the feed is older than this. */
const STALE_ON_FOCUS_MS = 30_000;
const SEEN_KEY = 'apex-feed-seen';

function CaughtUp({ end = false }: { end?: boolean }) {
  const c = useColors();
  return (
    <View accessibilityRole="text" className="items-center px-4 py-7">
      <CircleCheck size={30} strokeWidth={1.5} color={c.accent} />
      <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15, marginTop: 10 }}>You’re all caught up</Text>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 3 }}>
        {end ? 'That’s every hike from you and the people you follow.' : 'You’ve seen everything new. Older hikes are below.'}
      </Text>
    </View>
  );
}

function Header({ search = false }: { search?: boolean }) {
  const c = useColors();
  const router = useRouter();
  const unread = useUnreadCount();
  const { profile } = useMyProfile();
  return (
    <View className="flex-row items-center px-4">
      <Wordmark />
      {search ? <HomeSearchButton /> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={unread > 0 ? `Notifications, ${unread} new` : 'Notifications'}
        onPress={() => router.push('/notifications')}
        hitSlop={8}
        className={`${search ? '' : 'ml-auto '}items-center justify-center active:opacity-70`}
        style={{ minHeight: 48, minWidth: 48 }}
      >
        <SymbolIcon name="bell" fallback={Bell} size={21} color={c.fg2} />
        {unread > 0 ? (
          <View
            className="absolute rounded-full"
            style={{ top: 9, right: 2, width: 9, height: 9, backgroundColor: c.disliked, borderWidth: 1.5, borderColor: c.bg }}
          />
        ) : null}
      </Pressable>
      {profile ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Your profile and ranked list"
          onPress={() => router.push({ pathname: '/friend/[id]', params: { id: profile.id } })}
          hitSlop={8}
          className="ml-1 items-center justify-center active:opacity-70"
          style={{ minHeight: 48, minWidth: 48 }}
        >
          <Avatar name={profile.display_name} size={30} path={profile.avatar_path} />
        </Pressable>
      ) : null}
    </View>
  );
}

function EmptyFeed() {
  const c = useColors();
  const router = useRouter();
  const { people, loading } = useMyFollowing();
  const noOne = !loading && people.length === 0;
  return (
    <View className="mx-4 mt-6 rounded-2xl bg-surface px-5 py-7">
      <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 19 }}>
        {noOne ? 'Follow the people you hike with' : 'No hikes yet'}
      </Text>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, marginTop: 6 }}>
        {noOne
          ? 'Their hikes and ranked lists show up here, and yours show up for anyone who follows you.'
          : 'When you or people you follow log a hike, it shows up here.'}
      </Text>
      <View className="mt-5">
        {noOne ? (
          <PrimaryButton tone="ink" label="Find hikers" onPress={() => router.push('/add-friends')} />
        ) : (
          <SecondaryButton label="Browse trails" onPress={() => router.push('/trails')} />
        )}
      </View>
    </View>
  );
}

function Feed() {
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabInset = useTabBarInset();
  const { posts, loading, refreshing, error, refetch, loadMore, loadingMore, hasMore } = useFeed();
  const like = useLike();
  const games = useGamePosts();
  const gameLike = useGameLike();
  const items = useMemo(() => mergeFeed(posts, games.posts, hasMore), [posts, games.posts, hasMore]);
  const safety = useSafetyMenu();
  const mine = useMyRankedTrails();
  const lastFetch = useRef(0);
  const list = useRef<FlatList<FeedItem<FeedPost>>>(null);
  // A second tap on Home scrolls back to the newest post.
  useScrollToTop(list);
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  // What they'd seen when they last left Home. Read on arrival, so the marker
  // stays put while they scroll; written whenever they leave.
  const [seenUpTo, setSeenUpTo] = useState<string | null>(null);
  const newest = items[0]?.at ?? null;
  const newestRef = useRef(newest);
  newestRef.current = newest;
  const markSeen = useCallback(() => {
    if (newestRef.current) void AsyncStorage.setItem(SEEN_KEY, newestRef.current).catch(() => undefined);
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background') markSeen();
    });
    return () => sub.remove();
  }, [markSeen]);
  useFocusEffect(
    useCallback(() => {
      void AsyncStorage.getItem(SEEN_KEY).then(setSeenUpTo).catch(() => undefined);
      return markSeen;
    }, [markSeen]),
  );
  const marker = caughtUpIndex(
    items.map((item) => item.at),
    seenUpTo,
  );

  useFocusEffect(
    useCallback(() => {
      const now = Date.now();
      if (lastFetch.current && now - lastFetch.current > STALE_ON_FOCUS_MS) void refetch();
      lastFetch.current = now;
    }, [refetch]),
  );

  const queryClient = useQueryClient();
  const open = useCallback(
    (post: FeedPost, focusComment?: boolean) => {
      // The post itself comes from the feed; start the comments now so they're there on arrival.
      void queryClient.prefetchQuery({ queryKey: ['comments', post.id], queryFn: () => fetchComments(post.id) });
      router.push({ pathname: '/post/[id]', params: focusComment ? { id: post.id, comment: '1' } : { id: post.id } });
    },
    [queryClient, router],
  );
  const openGame = useCallback(
    (post: GamePost, focusComment?: boolean) =>
      router.push({
        pathname: '/game-post',
        params: { owner: post.ownerId, game: post.game, day: post.day, ...(focusComment ? { comment: '1' } : {}) },
      }),
    [router],
  );

  let empty = null;
  if (loading) {
    // First sign-in only: the feed was prefetched during the opening screen, and is cached after.
    empty = (
      <View className="px-4 pt-5">
        <Skeleton shape="post" count={3} />
      </View>
    );
  } else if (error) {
    empty = (
      <View className="mx-4 mt-6 gap-3 rounded-2xl bg-surface px-5 py-6">
        <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 18 }}>Couldn’t load your feed</Text>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>{error}</Text>
        <SecondaryButton label="Try again" onPress={() => void refetch()} />
      </View>
    );
  } else {
    empty = (
      <View>
        <EmptyFeed />
      </View>
    );
  }

  return (
    <Animated.FlatList
      ref={list}
      onScroll={onScroll}
      scrollEventThrottle={16}
      className="flex-1 bg-bg"
      data={items}
      keyExtractor={(item) => item.post.id}
      renderItem={({ item, index }: { item: FeedItem<FeedPost>; index: number }) => (
        <View>
          {index === marker ? <CaughtUp /> : null}
          <Animated.View entering={index < 6 ? riseIn(index) : undefined} style={{ paddingHorizontal: 16, paddingBottom: 16, paddingTop: 20 }}>
            {item.kind === 'game' ? (
              <GamePostCard post={item.post} onLike={gameLike} onOpen={openGame} />
            ) : (
              <PostCard
                post={item.post}
                feed={posts}
                mine={mine}
                onLike={like}
                onOpen={open}
                onMore={(post) => safety({ person: post.authorId, name: post.displayName, post: post.id })}
              />
            )}
          </Animated.View>
          {/* The game and nearby trails sit after the first hike, so a friend's post shows on opening. */}
          {index === 0 ? (
            <>
              <TrailWordsCard />
              <NearbyTrails />
            </>
          ) : null}
          {index === Math.min(2, items.length - 1) ? <TastePicks /> : null}
        </View>
      )}
      ItemSeparatorComponent={() => <View className="mx-4 h-px bg-raised" />}
      ListHeaderComponent={
        <View>
          <HeaderContours scrollY={scrollY} />
          <Header search />
          <WeekHero tourTarget />
          <StartHikeCard />
          {items.length === 0 ? (
            <>
              <TrailWordsCard />
              <NearbyTrails />
            </>
          ) : null}
          <View className="px-4">
            <NotificationAsk />
          </View>
          {items.length > 0 ? (
            <Text
              accessibilityRole="header"
              style={{ marginHorizontal: 16, marginTop: 22, color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}
            >
              Following
            </Text>
          ) : null}
        </View>
      }
      ListEmptyComponent={empty}
      ListFooterComponent={
        loadingMore ? null : items.length > 0 && !hasMore && marker === null ? (
          <CaughtUp end />
        ) : null
      }
      onEndReached={loadMore}
      // Fetch the next page well before the end, so scrolling never waits.
      onEndReachedThreshold={2}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => {
          void refetch();
          void games.refetch();
        }} tintColor={c.fgMuted} />
      }
      contentContainerStyle={[tabletColumn, { paddingTop: insets.top + 12, paddingBottom: tabInset + 32 }]}
    />
  );
}

/** Brown topo rings behind the top of Home, as on Log. They grow on pull-down and drift as you scroll. */
function HeaderContours({ scrollY }: { scrollY: SharedValue<number> }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return <TopoHeader seed="home" width={width} height={300} top={-(insets.top + 12)} scrollY={scrollY} color={withAlpha(c.climb, 0.28)} />;
}

/**
 * Home, signed in: a search button, this week, Start a hike, then friends' ranked hikes,
 * with the game and nearby trails after the first. Signed out: the search bar, this
 * week, Start a hike, the game, trails near you and a sign-in strip.
 */
export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const tabInset = useTabBarInset();
  const { session, profile } = useMyProfile();
  const scroll = useRef<ScrollView>(null);
  useScrollToTop(scroll);
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  if (session && profile) return <Feed />;

  return (
    <Animated.ScrollView
      ref={scroll}
      onScroll={onScroll}
      scrollEventThrottle={16}
      className="flex-1 bg-bg"
      contentContainerStyle={[tabletColumn, { paddingTop: insets.top + 12, paddingBottom: tabInset + 32 }]}
    >
      <HeaderContours scrollY={scrollY} />
      <Header />
      <HomeSearchBar />
      <WeekHero tourTarget />
      <StartHikeCard />
      <TrailWordsCard />
      <NearbyTrails />
      <SignInStrip />
    </Animated.ScrollView>
  );
}
