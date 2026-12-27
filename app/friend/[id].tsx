import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { HeaderHeightContext } from 'expo-router/build/react-navigation/elements';
import { useContext, useState, type ReactNode } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';

import { GoatSays } from '@/components/brand/GoatSays';
import { PostCard } from '@/components/feed/PostCard';
import { Skeleton } from '@/components/motion';
import { useSafetyMenu } from '@/components/safety/useSafetyMenu';
import { ProfileAvatar } from '@/components/profile/ProfileAvatar';
import { FollowButton } from '@/components/social/FollowButton';
import { SignInGate } from '@/components/social/SignInGate';
import { useColors } from '@/hooks/useColors';
import { useLike, usePersonPosts } from '@/hooks/useFeed';
import { useFollowCounts } from '@/hooks/useFollows';
import { useFriendships, usePerson } from '@/hooks/useFriends';
import { useMyRankedTrails } from '@/hooks/useMyRankedTrails';
import type { FeedPost } from '@/lib/feed';
import { cardStyle, fonts } from '@/theme/tokens';
import { withAlpha } from '@/theme/color';
import { TopoHeader } from '@/components/motion/TopoHeader';
import { PersonTrophyCase } from '@/components/profile/Trophies';
import { ShareProfileButton } from '@/components/profile/ShareProfileButton';
import { FirstAscentBadge } from '@/components/profile/FirstAscentBadge';
import { JoinOrgChip } from '@/components/profile/JoinOrgChip';
import { OrgLabel } from '@/components/profile/OrgLabel';
import { RankedList } from '@/components/profile/RankedList';
import { TasteLine } from '@/components/profile/TasteLine';
import { Segmented } from '@/components/social/Segmented';
import { usePersonRankings, useTasteMatch } from '@/hooks/useRankLists';

/** A designed empty box: the goat says what will fill it. */
function EmptyShelf({ title, body }: { title: string; body: string; locked?: boolean }) {
  const c = useColors();
  return (
    <View
      style={{
        marginTop: 12,
        paddingTop: 18,
        paddingBottom: 16,
        paddingHorizontal: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: withAlpha(c.climb, 0.3),
        backgroundColor: withAlpha(c.climb, 0.05),
      }}
    >
      <GoatSays align="center" size={84} title={title} lines={[body]} />
    </View>
  );
}

/** Their hikes, newest first. Yours, and people you follow. */
function TheirHikes({ id, name, posts, loading, error, onMore }: {
  id: string;
  name: string;
  posts: FeedPost[];
  loading: boolean;
  error: string | null;
  onMore: (post: FeedPost) => void;
}) {
  const c = useColors();
  const router = useRouter();
  const like = useLike();
  const mine = useMyRankedTrails();
  const first = name.split(/\s+/)[0];
  return (
    <View className="mt-2 self-stretch" accessibilityLabel={`${first}’s hikes`}>
      {loading ? (
        <View className="mt-3">
          <Skeleton shape="row" count={3} />
        </View>
      ) : null}
      {error ? <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, marginTop: 8 }}>{error}</Text> : null}
      {!loading && !error && posts.length === 0 ? (
        <EmptyShelf title="No hikes yet" body={`${first}’s hikes land here, and on your Home, once they head out.`} />
      ) : null}
      {posts.map((post, index) => (
        <View key={post.id} className={index === 0 ? 'mt-4' : 'mt-4 border-t border-raised pt-5'}>
          <PostCard
            inCard
            post={post}
            feed={posts}
            mine={mine}
            onLike={like}
            onOpen={(p, focusComment) =>
              router.push({ pathname: '/post/[id]', params: focusComment ? { id: p.id, comment: '1' } : { id: p.id } })
            }
            onMore={post.authorId === id && !post.isMine ? onMore : undefined}
          />
        </View>
      ))}
    </View>
  );
}

/** `afterHeader`: shown under the name, buttons and note (Profile puts your week there). */
export function PersonPage({ id, afterHeader }: { id: string; afterHeader?: ReactNode }) {
  const c = useColors();
  const { person, loading, error } = usePerson(id);
  const { relationTo } = useFriendships();
  const router = useRouter();
  const safety = useSafetyMenu(() => (router.canGoBack() ? router.back() : router.replace('/social')));
  const { counts } = useFollowCounts(id);
  // Follow-only (040): following someone shows their hikes and their ranked list.
  const canSee = person ? ['friend', 'self'].includes(relationTo(person.id)) || counts?.iFollow === true : false;
  const canSeeList = canSee;
  const hikes = usePersonPosts(id, canSee);
  const list = usePersonRankings(id, canSeeList);
  const taste = useTasteMatch(id, canSeeList);
  const [chosenTab, setTab] = useState<'list' | 'hikes'>('list');
  const tab = canSeeList ? chosenTab : 'hikes';

  if (loading) {
    return (
      <View style={{ paddingTop: 16 }}>
        <Skeleton shape="row" count={5} />
      </View>
    );
  }
  if (error || !person) {
    return (
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15, marginTop: 24 }}>
        {error ?? 'This person isn’t on Apex anymore.'}
      </Text>
    );
  }

  const relation = relationTo(person.id);
  const note = relation !== 'self' && !counts?.iFollow ? `Follow ${person.display_name.split(/\s+/)[0] || person.display_name} to see their hikes and top 3.` : null;
  const first = person.display_name.split(/\s+/)[0] || person.display_name;

  return (
    <View className="items-center pt-6">
      {relation !== 'self' ? (
        <Stack.Screen
          options={{
            headerRight: () => <ShareProfileButton personId={person.id} username={person.username} name={person.display_name} self={false} inHeader />,
          }}
        />
      ) : null}
      <ProfileAvatar personId={person.id} name={person.display_name} path={person.avatar_path} self={relation === 'self'} />
      {/* Name, then handle, then the First Ascent tag on its own line (first 100 hikers only). */}
      <Text style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 26, textAlign: 'center', marginTop: 16 }}>
        {person.display_name}
      </Text>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15, marginTop: 2 }}>
        @{person.username}
      </Text>
      <FirstAscentBadge userId={person.id} size="lg" style={{ marginTop: 10 }} />
      <OrgLabel personId={person.id} size={14} center style={{ marginTop: 6 }} />
      {relation === 'self' ? <JoinOrgChip /> : null}
      {relation !== 'self' ? <TasteLine match={taste.data} firstName={first} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}>
        {counts ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${counts.followers} followers`}
              onPress={() => router.push({ pathname: '/follows/[id]', params: { id: person.id, kind: 'followers' } })}
              hitSlop={8}
            >
              <Text style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 14 }}>
                <Text style={{ fontFamily: fonts.uiSemibold, color: c.fg }}>{counts.followers}</Text>{' '}
                {counts.followers === 1 ? 'follower' : 'followers'}
              </Text>
            </Pressable>
            <Text style={{ color: c.fgFaint, fontSize: 14 }}>·</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${counts.following} following`}
              onPress={() => router.push({ pathname: '/follows/[id]', params: { id: person.id, kind: 'following' } })}
              hitSlop={8}
            >
              <Text style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 14 }}>
                <Text style={{ fontFamily: fonts.uiSemibold, color: c.fg }}>{counts.following}</Text> following
              </Text>
            </Pressable>
          </>
        ) : null}
      </View>
      <View className="mt-6" style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        {relation !== 'self' ? (
          <FollowButton personId={person.id} name={person.display_name} following={counts?.iFollow === true} />
        ) : null}
      </View>
      {note ? (
        <Text
          style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, marginTop: 14, textAlign: 'center' }}
        >
          {note}
        </Text>
      ) : null}
      {afterHeader ? <View style={{ alignSelf: 'stretch', marginHorizontal: -20 }}>{afterHeader}</View> : null}
      {relation !== 'self' ? (
        <View style={{ alignSelf: 'stretch', marginHorizontal: -20 }}>
          <PersonTrophyCase firstName={first} />
        </View>
      ) : null}
      <View style={[cardStyle(c), { alignSelf: 'stretch', marginTop: 24 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 18 }}>{relation === 'self' ? 'Your hikes' : `${first}’s hikes`}</Text>
        </View>
        {!canSee ? (
          <EmptyShelf locked title={`Follow ${first} to see their hikes`} body="Their top 3, flyovers and every hike they log show up here." />
        ) : null}
      {canSeeList ? (
        <View className="mt-4 self-stretch">
          <Segmented
            options={[
              { value: 'list', label: 'Top 3' },
              { value: 'hikes', label: 'Hikes' },
            ]}
            value={tab}
            onChange={setTab}
          />
        </View>
      ) : null}
      {canSee && tab === 'list' ? (
        <View className="mt-5 self-stretch">
          {list.loading ? <Skeleton shape="row" count={4} /> : null}
          {list.error ? (
            <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>{list.error}</Text>
          ) : null}
          {!list.loading && !list.error && list.data.length === 0 ? (
            <EmptyShelf
              title="No favorites yet"
              body={relation === 'self' ? 'Rank a hike and your top 3 show here.' : `${first}’s top 3 trails show here once they rank a hike.`}
            />
          ) : null}
          {list.data.length > 0 ? (
            <RankedList rows={list.data} firstName={first} self={relation === 'self'} />
          ) : null}
        </View>
      ) : null}
      {canSee && tab === 'hikes' ? (
        <TheirHikes
          id={person.id}
          name={person.display_name}
          posts={hikes.posts}
          loading={hikes.loading}
          error={hikes.error}
          onMore={(post) => safety({ person: post.authorId, name: post.displayName, post: post.id })}
        />
      ) : null}
      {canSee && tab === 'hikes' && hikes.hasMore ? (
        <Pressable accessibilityRole="button" onPress={hikes.loadMore} hitSlop={10} className="mt-6 active:opacity-60">
          <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 14 }}>
            {hikes.loadingMore ? 'Loading…' : 'Show older hikes'}
          </Text>
        </Pressable>
      ) : null}
      </View>
      {relation !== 'self' ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => safety({ person: person.id, name: person.display_name })}
          hitSlop={10}
          className="mt-10 active:opacity-60"
        >
          <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 14 }}>Report or block</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Someone's page. Invite links and QR codes open here (apex://friend/<id>). */
export default function FriendScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const { width } = useWindowDimensions();
  // The header is see-through here (app/_layout), so the topo runs to the top of the screen.
  // Outside a header (tests), the status bar plus a standard bar.
  const insets = useContext(SafeAreaInsetsContext);
  const headerHeight = useContext(HeaderHeightContext) ?? (insets?.top ?? 0) + 44;
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  return (
    <Animated.ScrollView
      onScroll={onScroll}
      scrollEventThrottle={16}
      className="flex-1 bg-bg"
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: headerHeight, paddingBottom: 40 }}
    >
      {/* The same topo lines as your own Profile, drawn from their id so each page has its own. */}
      <TopoHeader seed={`person-${id ?? ''}`} width={width} height={300 + headerHeight} scrollY={scrollY} color={withAlpha(c.climb, 0.28)} />
      <SignInGate why="add friends">{() => (id ? <PersonPage id={id} /> : null)}</SignInGate>
    </Animated.ScrollView>
  );
}
