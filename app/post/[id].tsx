import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/build/react-navigation/elements';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';

import { Skeleton } from '@/components/motion';
import { CommentBox, CommentThreads, useCommentDraft } from '@/components/feed/CommentThreads';
import { PostCard } from '@/components/feed/PostCard';
import { useSafetyMenu } from '@/components/safety/useSafetyMenu';
import { SignInGate } from '@/components/social/SignInGate';
import { ShareHikeSheet } from '@/components/share/ShareHikeSheet';
import { useColors } from '@/hooks/useColors';
import { useScreenshotShare } from '@/hooks/useScreenshotShare';
import { useComments, useLike, usePost } from '@/hooks/useFeed';
import { useMyRankedTrails } from '@/hooks/useMyRankedTrails';
import { useTrailCache } from '@/stores/trailCache';
import { fonts } from '@/theme/tokens';

function PostPage({ id, focusComment }: { id: string; focusComment: boolean }) {
  const c = useColors();
  const headerHeight = useHeaderHeight();
  const { post, loading, error } = usePost(id);
  const like = useLike();
  const mine = useMyRankedTrails();
  const router = useRouter();
  // Blocking the author leaves their post; blocking a commenter just hides them.
  const safety = useSafetyMenu(() => router.back());
  const commentSafety = useSafetyMenu();
  const { uid, comments, loading: commentsLoading, add, like: likeComment, remove } = useComments(id);
  const form = useCommentDraft(comments, add);
  // A post's id is its hike's id. Your own hike only: a screenshot of it offers the poster.
  const onPhone = useTrailCache((s) => s.logs.some((log) => log.id === id));
  const [sharing, setSharing] = useState(false);
  const focused = useIsFocused();
  useScreenshotShare(focused && post?.isMine === true && onPhone && !sharing, () => setSharing(true));

  // The feed already holds this post, so this only shows for a cold link.
  if (loading) {
    return (
      <View className="flex-1 bg-bg px-4 pt-4">
        <Skeleton shape="post" />
      </View>
    );
  }
  if (error || !post) {
    return (
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15, margin: 20 }}>
        {error ?? 'This hike isn’t shared with you anymore.'}
      </Text>
    );
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-bg"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}
    >
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <PostCard
          post={post}
          mine={mine}
          onLike={like}
          onOpen={(_, focus) => focus && form.input.current?.focus()}
          onMore={(p) => safety({ person: p.authorId, name: p.displayName, post: p.id })}
          full
        />

        <View className="mt-6 h-px bg-raised" />
        <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 17, marginTop: 16 }}>Comments</Text>
        {!commentsLoading && comments.length === 0 ? (
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, marginTop: 8 }}>
            {post.isMine ? 'No comments yet.' : `Say something to ${post.displayName.split(/\s+/)[0]}.`}
          </Text>
        ) : null}
        <CommentThreads
          comments={comments}
          uid={uid}
          ownsPost={post.isMine}
          onLike={likeComment}
          onReply={form.reply}
          onDelete={remove}
          onMore={(comment) => commentSafety({ person: comment.userId, name: comment.displayName, comment: comment.id })}
        />
      </ScrollView>

      <CommentBox form={form} autoFocus={focusComment} />
      <ShareHikeSheet logId={sharing ? id : null} onClose={() => setSharing(false)} />
    </KeyboardAvoidingView>
  );
}

/** The full hike: a bigger map, every photo, all the notes, and comments. */
export default function PostScreen() {
  const { id, comment } = useLocalSearchParams<{ id: string; comment?: string }>();
  return (
    <View className="flex-1 bg-bg">
      <SignInGate why="see hikes from people you follow">
        {() => (id ? <PostPage id={String(id)} focusComment={comment === '1'} /> : null)}
      </SignInGate>
    </View>
  );
}
