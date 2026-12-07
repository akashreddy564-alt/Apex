import { useRouter } from 'expo-router';
import { Heart, MessageCircle, Play } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { haptics, PressScale } from '@/components/motion';
import { Avatar } from '@/components/social/Avatar';
import { useColors } from '@/hooks/useColors';
import { puzzleNumber } from '@/lib/daily/date';
import { gamePostLine, type GamePost } from '@/lib/gamePostRules';
import { hikeDayLabel } from '@/lib/postRules';
import { buildPuzzle, formatTime, WORD_COUNT } from '@/lib/trailwords/puzzle';
import { fonts, numericStyle } from '@/theme/tokens';

const PREVIEW = 6;

/** A corner of that day's board, with one found word picked out: the card's picture. */
function BoardPreview({ day }: { day: string }) {
  const c = useColors();
  const { grid, lit } = useMemo(() => {
    const puzzle = buildPuzzle(day);
    const cells = new Set<string>();
    const inCorner = puzzle.words.find((w) => w.cells.every(([r, col]) => r < PREVIEW && col < PREVIEW));
    for (const [r, col] of inCorner?.cells ?? []) cells.add(`${r}:${col}`);
    return { grid: puzzle.grid.slice(0, PREVIEW).map((row) => row.slice(0, PREVIEW)), lit: cells };
  }, [day]);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: 92, height: 92, borderRadius: 14, backgroundColor: c.bg, padding: 6, justifyContent: 'space-between' }}
    >
      {grid.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {row.map((letter, col) => {
            const on = lit.has(`${r}:${col}`);
            return (
              <View
                key={col}
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 6,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: on ? c.climb : 'transparent',
                }}
              >
                <Text style={{ fontFamily: fonts.mono, fontSize: 8, color: on ? c.bg : c.fgFaint }}>{letter}</Text>
              </View>
            );
          })}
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
  const number = puzzleNumber(post.day);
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
          padding: 12,
          borderRadius: 18,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.raised,
        }}
      >
        <BoardPreview day={post.day} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.climb, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.4 }}>SWITCHBACK #{number}</Text>
          <Text style={{ color: c.fg, fontSize: 30, marginTop: 2, ...numericStyle('semibold') }}>
            {post.seconds != null ? formatTime(post.seconds) : 'Solved'}
          </Text>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>All {WORD_COUNT} words found</Text>
        </View>
      </View>

      <View style={{ marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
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
        <PressScale
          accessibilityRole="button"
          accessibilityLabel={`Play Switchback number ${number}`}
          onPress={play}
          style={{
            marginLeft: 'auto',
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
  );

  if (full || !onOpen) return body;
  return (
    <Pressable accessibilityHint="Opens the comments" onPress={() => onOpen(post)}>
      {body}
    </Pressable>
  );
}
