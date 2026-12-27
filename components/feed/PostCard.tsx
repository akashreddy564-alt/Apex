import { lacksPlace } from '@/lib/placeLabel';
import { useRouter } from 'expo-router';
import { Bookmark, Heart, MessageCircle, MoreHorizontal } from 'lucide-react-native';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { Pressable, Text, View } from 'react-native';

import { FeedBox, FeedPeaks } from '@/components/feed/FeedPeaks';
import { LikersSheet } from '@/components/feed/LikersSheet';
import { PostMedia } from '@/components/feed/PostMedia';
import { ScoreBadge } from '@/components/score/ScoreBadge';
import { Avatar } from '@/components/social/Avatar';
import { useColors } from '@/hooks/useColors';
import { formatCompactDuration, formatDistance, formatElevation } from '@/lib/format';
import { useMyRank } from '@/hooks/useMyListOrder';
import { placementLine } from '@/lib/listPlace';
import { batchLine, comparisonTag, hikeDayLabel, postVerb, type FeedPost, type MyRankedTrail } from '@/lib/postRules';
import { postReasons } from '@/lib/reasons';
import { difficultyRating } from '@/lib/trailDifficulty';
import { useSavedTrails } from '@/stores/savedTrailsStore';
import { PostDetails } from '@/components/feed/PostDetails';
import { ensureTrail } from '@/lib/catalogRemote';
import { useTrailCache } from '@/stores/trailCache';
import { fonts, numericStyle } from '@/theme/tokens';
import { haptics, PressScale, ReasonLine } from '@/components/motion';
import { FirstAscentBadge } from '@/components/profile/FirstAscentBadge';

function ActionButton({
  label,
  count,
  onPress,
  children,
  selected,
  end = false,
}: {
  label: string;
  count?: number;
  onPress: () => void;
  children: React.ReactNode;
  selected?: boolean;
  /** Holds its icon to the right, for the buttons at the row's end. */
  end?: boolean;
}) {
  const c = useColors();
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={count ? `${label}, ${count}` : label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      hitSlop={6}
      to={0.86}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, minWidth: 44, ...(end ? { justifyContent: 'flex-end' as const } : { paddingRight: 6 }) }}
    >
      {children}
      {count ? (
        <Text style={{ ...numericStyle('medium'), color: c.fg2, fontSize: 14 }}>{count}</Text>
      ) : null}
    </PressScale>
  );
}

interface PostCardProps {
  post: FeedPost;
  mine: MyRankedTrail[];
  onLike: (post: FeedPost) => void;
  /** Home: opens the full hike. Absent on the full hike view itself. */
  onOpen?: (post: FeedPost, focusComment?: boolean) => void;
  /** The full hike view shows every word of the notes and a taller strip. */
  full?: boolean;
  /** Already inside a card, as on a person's page: no box of its own, so no peaks. */
  inCard?: boolean;
  /** Report or block, on other people's posts. */
  onMore?: (post: FeedPost) => void;
  /** The loaded feed. Reasons compare this post with the same author's others in it. */
  feed?: readonly FeedPost[];
}

/**
 * One friend's hike (ranked or not, or a batch of past ones): who and where with the score, the numbers, the
 * route and photos, their notes, how it compares to yours, then like,
 * comment and save.
 */
export function PostCard({ post, mine, onLike, onOpen, full = false, inCard = false, onMore, feed }: PostCardProps) {
  const c = useColors();
  const router = useRouter();
  // In a feed the post opens on tap and sits in a box; the full page and the setup example don't.
  const boxed = Boolean(onOpen) && !full && !inCard;
  const [width, setWidth] = useState(0);
  const [likersOpen, setLikersOpen] = useState(false);
  const hasTrail = useTrailCache((s) => s.trails.some((trail) => trail.id === post.trailId));
  const saved = useSavedTrails((s) => s.saved.some((row) => row.trailId === post.trailId));
  const toggleSaved = useSavedTrails((s) => s.toggle);

  const firstName = post.displayName.split(/\s+/)[0] || post.displayName;
  const placement = placementLine({ ...post, firstName, isMine: post.isMine });
  const rankOf = useMyRank();
  const myRank = post.isMine ? null : rankOf(post.trailId);
  // Your own rank for the same trail says more than "ranked above your X"; show one or the other.
  const tag = myRank == null ? comparisonTag(post, mine) : null;
  const verb = postVerb(post);
  const batch = batchLine(post);
  const where = [batch || lacksPlace({ region: post.region }) ? null : post.region, post.hikedAt ? hikeDayLabel(post.hikedAt) : null].filter(Boolean).join(' · ');
  // A batch's numbers would read as totals for all of them; show only the trails.
  const stats = (batch ? [] : [
    post.distanceKm != null ? formatDistance(post.distanceKm) : null,
    post.elevationGainM != null ? formatElevation(post.elevationGainM) : null,
    post.durationSeconds != null ? formatCompactDuration(post.durationSeconds) : null,
    // This hike's own rating, never the trail's: no climb recorded, no rating.
    difficultyRating(post.distanceKm, post.elevationGainM)?.label ?? null,
  ]).filter((stat): stat is string => stat !== null);
  const reasons = useMemo(() => {
    if (!feed) return [];
    const name = post.displayName.split(/\s+/)[0] || post.displayName;
    return postReasons(post, feed, { mine: post.isMine, name }).map((reason) => ({
      text: reason.text,
      kind: reason.kind,
      value:
        reason.kind === 'distance'
          ? formatDistance(post.distanceKm ?? 0)
          : reason.kind === 'climb'
            ? formatElevation(post.elevationGainM ?? 0)
            : formatCompactDuration(post.durationSeconds ?? 0),
    }));
  }, [feed, post]);

  const openPerson = () => {
    if (post.isMine) return;
    router.push({ pathname: '/friend/[id]', params: { id: post.authorId } });
  };
  const openTrail = () => {
    if (hasTrail) {
      router.push({ pathname: '/trail/[id]', params: { id: post.trailId } });
      return;
    }
    // A catalog trail this phone hasn't fetched yet (the big catalog lives on the server).
    void ensureTrail(post.trailId).then((trail) => {
      if (trail) router.push({ pathname: '/trail/[id]', params: { id: trail.id } });
      else onOpen?.(post);
    });
  };

  const body = (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View className="flex-row items-start gap-3">
        <Pressable
          accessibilityRole={post.isMine ? undefined : 'button'}
          accessibilityLabel={post.isMine ? undefined : `${post.displayName}’s page`}
          onPress={openPerson}
          disabled={post.isMine}
          hitSlop={4}
        >
          <Avatar name={post.displayName} userId={post.authorId} size={38} />
        </Pressable>
        <View className="flex-1">
          <Text style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 15, lineHeight: 20 }}>
            <Text onPress={post.isMine ? undefined : openPerson} style={{ color: c.fg, fontFamily: fonts.uiSemibold }}>
              {post.isMine ? 'You' : post.displayName}
            </Text>
            {verb.before}
            {verb.showTrail ? (
              <Text onPress={openTrail} style={{ color: c.fg, fontFamily: fonts.uiSemibold }}>
                {post.trailName}
              </Text>
            ) : null}
          </Text>
          {batch ? (
            <Text onPress={openTrail} numberOfLines={2} style={{ color: c.fg, fontFamily: fonts.uiMedium, fontSize: 14, marginTop: 3 }}>
              {batch}
            </Text>
          ) : null}
          {placement ? (
            <Text style={{ ...numericStyle('semibold'), color: c.accent, fontSize: 15, marginTop: 3 }}>{placement}</Text>
          ) : null}
          <FirstAscentBadge userId={post.authorId} style={{ marginTop: 4 }} />
          {where ? (
            <Text numberOfLines={1} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>
              {where}
            </Text>
          ) : null}
          {myRank != null ? (
            <Text style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 13, marginTop: 4 }}>
              You have it at <Text style={{ ...numericStyle('semibold'), color: c.fg }}>#{myRank}</Text>
            </Text>
          ) : null}
        </View>
        {post.bucket ? <ScoreBadge bucket={post.bucket} count={post.bucketSize} score={post.score} /> : null}
      </View>

      {stats.length > 0 ? (
        <Text style={{ ...numericStyle('medium'), color: c.fgMuted, fontSize: 13, marginTop: 12 }}>
          {stats.join(' · ')}
        </Text>
      ) : null}

      {reasons.length > 0 ? (
        <View className="mt-3">
          {reasons.map((reason, i) => (
            <ReasonLine
              key={reason.text}
              value={reason.value}
              text={reason.text}
              first={i === 0}
              tone={reason.kind === 'distance' ? c.distance : reason.kind === 'climb' ? c.climb : undefined}
            />
          ))}
        </View>
      ) : null}

      {(!batch && post.route.length >= 2) || post.photos.length > 0 ? (
        <View className="mt-4">
          <PostMedia
            route={batch ? [] : post.route}
            photos={post.photos}
            width={width}
            tile={boxed ? c.bg : c.surface}
            height={full ? Math.round(width * 0.8) : Math.round(width * 0.62)}
            onTap={full ? undefined : () => onOpen?.(post)}
            onDoubleTap={() => {
              if (!post.liked) onLike(post);
            }}
          />
        </View>
      ) : null}

      {post.notes ? (
        <Text
          numberOfLines={full ? undefined : 3}
          style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, marginTop: 12 }}
        >
          {post.notes}
        </Text>
      ) : null}

      <PostDetails post={post} full={full} />

      {tag ? (
        <View
          className="mt-3 self-start rounded-full px-3 py-1.5"
          style={{ borderWidth: 1, borderColor: c.accent }}
        >
          <Text style={{ color: c.accent, fontFamily: fonts.uiMedium, fontSize: 13 }}>{tag}</Text>
        </View>
      ) : null}

      <TapShield>
      <View className={`mt-2 flex-row items-center ${boxed ? 'gap-2' : 'gap-4'}`}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <ActionButton label={post.liked ? 'Unlike' : 'Like'} onPress={() => onLike(post)} selected={post.liked}>
            <Heart
              size={21}
              strokeWidth={1.7}
              color={post.liked ? c.disliked : c.fg2}
              fill={post.liked ? c.disliked : 'transparent'}
            />
          </ActionButton>
          {post.likeCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${post.likeCount} ${post.likeCount === 1 ? 'like' : 'likes'}, see who`}
              onPress={() => setLikersOpen(true)}
              hitSlop={8}
              style={{ minHeight: 44, justifyContent: 'center', paddingRight: 8, marginLeft: -6 }}
            >
              <Text style={{ ...numericStyle('medium'), color: c.fg2, fontSize: 14 }}>{post.likeCount}</Text>
            </Pressable>
          ) : null}
        </View>
        <ActionButton label="Comment" count={post.commentCount} onPress={() => onOpen?.(post, true)}>
          <MessageCircle size={21} strokeWidth={1.7} color={c.fg2} />
        </ActionButton>
        {boxed ? <FeedPeaks /> : null}
        {/* The same width on every post, so the peaks stand in the same place. */}
        <View style={{ marginLeft: 'auto', minWidth: boxed ? 88 : undefined, flexDirection: 'row', justifyContent: 'flex-end' }}>
          {post.isMine ? null : (
            <ActionButton
              end
              label={saved ? 'Saved to want to hike' : 'Save trail'}
              onPress={() => toggleSaved({ trailId: post.trailId, name: post.trailName, region: post.region })}
              selected={saved}
            >
              <Bookmark size={21} strokeWidth={1.7} color={saved ? c.accent : c.fg2} fill={saved ? c.accent : 'transparent'} />
            </ActionButton>
          )}
          {!post.isMine && onMore ? (
          <ActionButton end label={`More for ${post.displayName}’s hike`} onPress={() => onMore(post)}>
            <MoreHorizontal size={21} strokeWidth={1.7} color={c.fg2} />
          </ActionButton>
          ) : null}
        </View>
      </View>
      </TapShield>
      <LikersSheet postId={likersOpen ? post.id : null} onClose={() => setLikersOpen(false)} />
    </View>
  );

  return <DoubleTapLike post={post} onLike={onLike} onOpen={full ? undefined : onOpen}>{boxed ? <FeedBox>{body}</FeedBox> : body}</DoubleTapLike>;
}

type TapGesture = ReturnType<typeof Gesture.Tap>;
/** A finger that moves farther than this is a swipe or a scroll, not a tap, so it never opens the post. */
export const TAP_SLOP = 10;
const ShieldContext = createContext<TapGesture | null>(null);

/**
 * Wrap a row of buttons inside a post. Taps on it stay with the buttons:
 * they never also open the post or count toward a double-tap like.
 */
export function TapShield({ children }: { children: ReactNode }) {
  const shield = useContext(ShieldContext);
  if (!shield) return <>{children}</>;
  return (
    <GestureDetector gesture={shield}>
      <View collapsable={false}>{children}</View>
    </GestureDetector>
  );
}

/**
 * Double-tap anywhere on a post to like it (never unlikes), with a heart
 * that pops in the middle. A single tap still opens the hike; it waits a
 * moment to be sure it isn't the first half of a double tap.
 */
export function DoubleTapLike<P extends { liked: boolean }>({
  post,
  onLike,
  onOpen,
  openHint = 'Opens the full hike',
  children,
}: {
  post: P;
  onLike: (post: P) => void;
  onOpen?: (post: P, focusComment?: boolean) => void;
  openHint?: string;
  children: ReactNode;
}) {
  const c = useColors();
  const reduceMotion = useReducedMotion();
  const burst = useSharedValue(0);
  const heart = useAnimatedStyle(() => ({ opacity: burst.value, transform: [{ scale: 0.5 + burst.value * 0.6 }] }));
  // Taps on the like, comment and save buttons land here and win, so the post's own taps stand down.
  const shield = useMemo(() => Gesture.Tap().cancelsTouchesInView(false), []);
  const doubleTap = Gesture.Tap()
    .requireExternalGestureToFail(shield)
    .maxDistance(TAP_SLOP)
    .numberOfTaps(2)
    .maxDelay(260)
    .runOnJS(true)
    .onEnd((_e, success) => {
      if (!success) return;
      if (!post.liked) onLike(post);
      haptics.tapLight();
      burst.value = reduceMotion
        ? withSequence(withTiming(1, { duration: 24 }), withTiming(0, { duration: 150 }))
        : // ~30% of the old spring-and-fade (about 1.3 s): a quick pop, then gone.
          withSequence(withTiming(1, { duration: 120, easing: Easing.out(Easing.back(2)) }), withTiming(0, { duration: 160 }));
    });
  const singleTap = Gesture.Tap()
    .requireExternalGestureToFail(shield)
    .maxDistance(TAP_SLOP)
    .enabled(Boolean(onOpen))
    .runOnJS(true)
    .onEnd((_e, success) => {
      if (success) onOpen?.(post);
    });
  return (
    <ShieldContext.Provider value={shield}>
    <GestureDetector gesture={Gesture.Exclusive(doubleTap, singleTap)}>
      <View
        // Screen readers get the same two things as touch: open, and a Like action.
        accessible={Boolean(onOpen)}
        accessibilityRole={onOpen ? 'button' : undefined}
        accessibilityHint={onOpen ? openHint : undefined}
        onAccessibilityTap={onOpen ? () => onOpen(post) : undefined}
        accessibilityActions={onOpen ? [{ name: 'like', label: post.liked ? 'Unlike' : 'Like' }] : undefined}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'like') onLike(post);
        }}
      >
        {children}
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: '40%', alignSelf: 'center' }, heart]}>
          <Heart size={72} color={c.disliked} fill={c.disliked} strokeWidth={0} />
        </Animated.View>
      </View>
    </GestureDetector>
    </ShieldContext.Provider>
  );
}
