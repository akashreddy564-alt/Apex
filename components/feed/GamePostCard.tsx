import { useRouter } from 'expo-router';
import { Flame, Heart, MessageCircle, Play } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { haptics, PressScale } from '@/components/motion';
import { Avatar } from '@/components/social/Avatar';
import { FeedBox, FeedPeaks } from '@/components/feed/FeedPeaks';
import { DoubleTapLike, TapShield } from '@/components/feed/PostCard';
import { useColors } from '@/hooks/useColors';
import { switchbackNumber } from '@/lib/daily/date';
import { gamePostLine, type GamePost } from '@/lib/gamePostRules';
import { hikeDayLabel } from '@/lib/postRules';
import { buildPuzzle, formatTime, WORD_COUNT } from '@/lib/trailwords/puzzle';
import { fonts, numericStyle } from '@/theme/tokens';

const PREVIEW = 6;

/** A corner of that day's board, letters only: nothing picked out, so the card never gives an answer away. */
function BoardPreview({ day }: { day: string }) {
  const c = useColors();
  const grid = useMemo(() => buildPuzzle(day).grid.slice(0, PREVIEW).map((row) => row.slice(0, PREVIEW)), [day]);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: 92, height: 92, borderRadius: 14, backgroundColor: c.bg, padding: 6, justifyContent: 'space-between' }}
    >
      {grid.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {row.map((letter, col) => (
            <View key={col} style={{ width: 12, height: 12, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.mono, fontSize: 8, color: c.fgFaint }}>{letter}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export interface GamePostCardProps {
  post: GamePost;
  onLike: (post: GamePost) => void;
  /** Opens the post's comments; `focus` puts the cursor in the comment box. */
  onOpen?: (post: GamePost, focus?: boolean) => void;
  full?: boolean;
}

/** "Akash played Switchback #214": their time in a box, with like, comment and play. */
export function GamePostCard({ post, onLike, onOpen, full = false }: GamePostCardProps) {
  const c = useColors();
  const router = useRouter();
  // Boxed in a feed, as hike posts are; on its own page the result has the box instead.
  const boxed = Boolean(onOpen) && !full;
  const number = switchbackNumber(post.day);
  const line = gamePostLine(post, number);
  const openPerson = () => {
    if (!post.isMine) router.push({ pathname: '/friend/[id]', params: { id: post.ownerId } });
  };
  const play = () => {
    haptics.tapLight();
    router.push({ pathname: '/trailwords', params: { date: post.day } });
  };

  const body = (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable
          accessibilityRole={post.isMine ? undefined : 'button'}
          accessibilityLabel={post.isMine ? undefined : `${post.displayName}’s page`}
          onPress={openPerson}
          disabled={post.isMine}
          hitSlop={4}
        >
          <Avatar name={post.displayName} path={post.avatarPath} size={38} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 15, lineHeight: 20 }}>
            <Text onPress={post.isMine ? undefined : openPerson} style={{ color: c.fg, fontFamily: fonts.uiSemibold }}>
              {line.who}
            </Text>
            {line.rest}
          </Text>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>{hikeDayLabel(post.sharedAt)}</Text>
        </View>
      </View>

      <View
        style={{
          marginTop: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          ...(boxed ? null : { padding: 12, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.raised }),
        }}
      >
        <BoardPreview day={post.day} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.climb, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.4 }}>SWITCHBACK #{number}</Text>
          <Text style={{ color: c.fg, fontSize: 30, marginTop: 2, ...numericStyle('semibold') }}>
            {post.seconds != null ? formatTime(post.seconds) : 'Solved'}
          </Text>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>All {WORD_COUNT} words found</Text>
          {post.streak != null && post.streak >= 2 ? (
            <View
              accessibilityLabel={`${post.streak} day streak`}
              style={{ marginTop: 6, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: c.streak }}
            >
              <Flame size={12} strokeWidth={2.2} color={c.bg} />
              <Text style={{ color: c.bg, fontSize: 12, ...numericStyle('semibold') }}>{post.streak} day streak</Text>
            </View>
          ) : null}
        </View>
      </View>

      <TapShield>
      <View style={{ marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: boxed ? 12 : 16 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${post.liked ? 'Unlike' : 'Like'}, ${post.likeCount} ${post.likeCount === 1 ? 'like' : 'likes'}`}
          accessibilityState={{ selected: post.liked }}
          onPress={() => {
            haptics.tapLight();
            onLike(post);
          }}
          hitSlop={8}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}
        >
          <Heart size={21} strokeWidth={1.7} color={post.liked ? c.disliked : c.fg2} fill={post.liked ? c.disliked : 'transparent'} />
          {post.likeCount > 0 ? (
            <Text style={{ color: c.fg2, fontSize: 14, ...numericStyle('medium') }}>{post.likeCount}</Text>
          ) : null}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Comment, ${post.commentCount} ${post.commentCount === 1 ? 'comment' : 'comments'}`}
          onPress={() => onOpen?.(post, true)}
          hitSlop={8}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}
        >
          <MessageCircle size={21} strokeWidth={1.7} color={c.fg2} />
          {post.commentCount > 0 ? (
            <Text style={{ color: c.fg2, fontSize: 14, ...numericStyle('medium') }}>{post.commentCount}</Text>
          ) : null}
        </Pressable>
        {boxed ? <FeedPeaks /> : null}
        <View style={{ marginLeft: 'auto', minWidth: boxed ? 88 : undefined, alignItems: 'flex-end' }}>
        <PressScale
          accessibilityRole="button"
          accessibilityLabel={`Play Switchback number ${number}`}
          onPress={play}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            paddingHorizontal: 14,
            height: 36,
            borderRadius: 18,
            backgroundColor: c.accent,
          }}
        >
          <Play size={14} strokeWidth={2} color={c.onAccent} fill={c.onAccent} />
          <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 14 }}>Play</Text>
        </PressScale>
        </View>
      </View>
      </TapShield>
    </View>
  );

  // Double-tap anywhere to like, like a hike post; a single tap opens the comments.
  return (
    <DoubleTapLike post={post} onLike={onLike} onOpen={full ? undefined : onOpen} openHint="Opens the comments">
      {boxed ? <FeedBox>{body}</FeedBox> : body}
    </DoubleTapLike>
  );
}
