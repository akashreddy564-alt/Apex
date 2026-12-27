import { useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/build/react-navigation/elements';
import { useMemo } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';

import { CommentBox, CommentThreads, useCommentDraft } from '@/components/feed/CommentThreads';
import { GamePostCard } from '@/components/feed/GamePostCard';
import { useSafetyMenu } from '@/components/safety/useSafetyMenu';
import { SignInGate } from '@/components/social/SignInGate';
import { useColors } from '@/hooks/useColors';
import { useGameComments, useGameLike, useGamePosts } from '@/hooks/useGamePosts';
import { isDateKey } from '@/lib/daily/date';
import { gamePostId } from '@/lib/gamePostRules';
import { fonts } from '@/theme/tokens';

function Page({ owner, game, day, focus }: { owner: string; game: string; day: string; focus: boolean }) {
  const c = useColors();
  const headerHeight = useHeaderHeight();
  const { posts } = useGamePosts();
  const like = useGameLike();
  const safety = useSafetyMenu();
  const id = gamePostId(owner, game, day);
  const post = posts.find((row) => row.id === id) ?? null;
  const ref = useMemo(() => ({ id, ownerId: owner, game, day }), [id, owner, game, day]);
  const { uid, comments, loading, add, like: likeComment, remove } = useGameComments(ref);
  const form = useCommentDraft(comments, add);
  const isOwner = uid === owner;

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-bg"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}
    >
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {post ? <GamePostCard post={post} onLike={like} onOpen={() => form.input.current?.focus()} full /> : null}
        <View className="mt-6 h-px bg-raised" />
        <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 17, marginTop: 16 }}>Comments</Text>
        {!loading && comments.length === 0 ? (
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, marginTop: 8 }}>
            {isOwner ? 'No comments yet.' : post ? `Say something to ${post.displayName.split(/\s+/)[0]}.` : 'No comments yet.'}
          </Text>
        ) : null}
        <CommentThreads
          comments={comments}
          uid={uid}
          ownsPost={isOwner}
          onLike={likeComment}
          onReply={form.reply}
          onDelete={remove}
          onMore={(comment) => safety({ person: comment.userId, name: comment.displayName })}
        />
      </ScrollView>

      <CommentBox form={form} autoFocus={focus} />
    </KeyboardAvoidingView>
  );
}

/** One shared Switchback result, with its comments. */
export default function GamePostScreen() {
  const params = useLocalSearchParams<{ owner?: string; game?: string; day?: string; comment?: string }>();
  const owner = String(params.owner ?? '');
  const game = String(params.game ?? 'trailwords');
  const day = String(params.day ?? '');
  return (
    <View className="flex-1 bg-bg">
      <SignInGate why="see comments">
        {() => (owner && isDateKey(day) ? <Page owner={owner} game={game} day={day} focus={params.comment === '1'} /> : null)}
      </SignInGate>
    </View>
  );
}
