import { Heart, SendHorizontal, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/components/motion';
import { Avatar } from '@/components/social/Avatar';
import { useColors } from '@/hooks/useColors';
import { threadComments } from '@/lib/commentThreads';
import { COMMENT_MAX } from '@/lib/feed';
import { hikeDayLabel } from '@/lib/postRules';
import { fonts, numericStyle } from '@/theme/tokens';

/** What a comment on a hike and one on a Switchback post have in common. */
export interface ThreadComment {
  id: string;
  userId: string;
  displayName: string;
  /** Switchback comments come with it; hike ones look it up by person. */
  avatarPath?: string | null;
  body: string;
  createdAt: string;
  parentId?: string | null;
  likeCount?: number;
  liked?: boolean;
  pending?: boolean;
}

function CommentRow({
  comment,
  reply,
  canDelete,
  onLike,
  onReply,
  onDelete,
  onMore,
}: {
  comment: ThreadComment;
  reply: boolean;
  canDelete: boolean;
  onLike: () => void;
  onReply: () => void;
  onDelete: () => void;
  /** Report or block, on other people's comments (long press). */
  onMore?: () => void;
}) {
  const c = useColors();
  const likes = comment.likeCount ?? 0;
  const liked = comment.liked === true;
  const size = reply ? 26 : 30;
  const action = { color: c.fgMuted, fontFamily: fonts.uiSemibold, fontSize: 13 } as const;
  return (
    <Pressable
      // Not one element: a screen reader has to reach Reply and Like inside it.
      accessible={false}
      onLongPress={onMore}
      disabled={!onMore}
      style={{ flexDirection: 'row', gap: 12, paddingTop: 12, paddingLeft: reply ? 42 : 0, opacity: comment.pending ? 0.55 : 1 }}
    >
      {comment.avatarPath === undefined ? (
        <Avatar name={comment.displayName} userId={comment.userId} size={size} />
      ) : (
        <Avatar name={comment.displayName} path={comment.avatarPath} size={size} />
      )}
      <View className="flex-1">
        <Text
          accessibilityHint={onMore ? 'Report or block is in the actions' : undefined}
          accessibilityActions={onMore ? [{ name: 'longpress', label: 'Report or block' }] : undefined}
          onAccessibilityAction={() => onMore?.()}
          style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}
        >
          <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold }}>{comment.displayName}</Text>
          {'  '}
          {comment.pending ? 'Sending' : hikeDayLabel(comment.createdAt)}
        </Text>
        <Text style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, marginTop: 2 }}>{comment.body}</Text>
        {comment.pending ? null : (
          <View style={{ flexDirection: 'row', gap: 20 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Reply to ${comment.displayName}`}
              onPress={onReply}
              hitSlop={8}
              className="active:opacity-60"
              style={{ minHeight: 30, justifyContent: 'center' }}
            >
              <Text style={action}>Reply</Text>
            </Pressable>
            {canDelete ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Delete comment"
                onPress={onDelete}
                hitSlop={8}
                className="active:opacity-60"
                style={{ minHeight: 30, justifyContent: 'center' }}
              >
                <Text style={action}>Delete</Text>
              </Pressable>
            ) : null}
          </View>
        )}
      </View>
      {comment.pending ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${liked ? 'Unlike' : 'Like'} ${comment.displayName}’s comment${likes ? `, ${likes}` : ''}`}
          accessibilityState={{ selected: liked }}
          onPress={() => {
            haptics.tapLight();
            onLike();
          }}
          hitSlop={6}
          className="active:opacity-60"
          style={{ width: 36, minHeight: 40, alignItems: 'center', paddingTop: 6 }}
        >
          <Heart size={16} strokeWidth={1.8} color={liked ? c.disliked : c.fgMuted} fill={liked ? c.disliked : 'transparent'} />
          {likes > 0 ? (
            <Text style={{ ...numericStyle('medium'), color: liked ? c.disliked : c.fgMuted, fontSize: 12, marginTop: 3 }}>{likes}</Text>
          ) : null}
        </Pressable>
      )}
    </Pressable>
  );
}

/** A post's comments, each with its replies under it. */
export function CommentThreads<T extends ThreadComment>({
  comments,
  uid,
  ownsPost,
  onLike,
  onReply,
  onDelete,
  onMore,
}: {
  comments: readonly T[];
  uid: string | null;
  /** You can delete any comment on your own post. */
  ownsPost: boolean;
  onLike: (comment: T) => void;
  onReply: (comment: T) => void;
  onDelete: (id: string) => void;
  onMore: (comment: T) => void;
}) {
  const row = (comment: T, replies: number) => (
    <CommentRow
      key={comment.id}
      comment={comment}
      reply={Boolean(comment.parentId)}
      canDelete={comment.userId === uid || ownsPost}
      onLike={() => onLike(comment)}
      onReply={() => onReply(comment)}
      onDelete={() =>
        Alert.alert(
          'Delete this comment?',
          replies === 0 ? undefined : replies === 1 ? 'Its reply goes too.' : `Its ${replies} replies go too.`,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => onDelete(comment.id) },
          ],
        )
      }
      onMore={comment.userId === uid ? undefined : () => onMore(comment)}
    />
  );
  return <>{threadComments(comments).flatMap((thread) => [row(thread.comment, thread.replies.length), ...thread.replies.map((r) => row(r, 0))])}</>;
}

/** What's being written, and which comment it answers. */
export function useCommentDraft<T extends ThreadComment>(comments: readonly T[], add: (body: string, replyTo?: T) => void) {
  const input = useRef<TextInput>(null);
  const [draft, setDraft] = useState('');
  const [picked, setPicked] = useState<T | null>(null);
  // Deleted or blocked while you were writing: it's an ordinary comment again.
  const replyTo = picked && comments.some((row) => row.id === picked.id) ? picked : null;
  return {
    input,
    draft,
    setDraft,
    replyTo,
    reply: (comment: T) => {
      setPicked(comment);
      input.current?.focus();
    },
    cancelReply: () => setPicked(null),
    send: () => {
      if (!draft.trim()) return;
      add(draft, replyTo ?? undefined);
      setDraft('');
      setPicked(null);
    },
  };
}

/** The box at the bottom of a post, with "Replying to" above it while you answer someone. */
export function CommentBox<T extends ThreadComment>({
  form,
  autoFocus,
}: {
  form: ReturnType<typeof useCommentDraft<T>>;
  autoFocus: boolean;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const empty = !form.draft.trim();
  return (
    <View className="border-t border-raised bg-bg" style={{ paddingBottom: Math.max(insets.bottom, 10) }}>
      {form.replyTo ? (
        <View className="flex-row items-center pl-4" style={{ minHeight: 40 }}>
          <Text numberOfLines={1} style={{ flex: 1, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>
            Replying to <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold }}>{form.replyTo.displayName}</Text>
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Stop replying"
            onPress={form.cancelReply}
            className="items-center justify-center active:opacity-60"
            style={{ width: 52, height: 40 }}
          >
            <X size={17} strokeWidth={1.8} color={c.fgMuted} />
          </Pressable>
        </View>
      ) : null}
      <View className={`flex-row items-end gap-2 px-4 ${form.replyTo ? '' : 'pt-2'}`}>
        <TextInput
          ref={form.input}
          value={form.draft}
          onChangeText={form.setDraft}
          placeholder={form.replyTo ? 'Write a reply' : 'Add a comment'}
          placeholderTextColor={c.fgFaint}
          autoFocus={autoFocus}
          multiline
          maxLength={COMMENT_MAX}
          accessibilityLabel={form.replyTo ? 'Reply' : 'Comment'}
          className="flex-1 rounded-2xl bg-surface px-4 py-2.5"
          style={{ color: c.fg, fontFamily: fonts.ui, fontSize: 15, maxHeight: 120, minHeight: 42 }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={form.replyTo ? 'Post reply' : 'Post comment'}
          accessibilityState={{ disabled: empty }}
          disabled={empty}
          onPress={form.send}
          className="items-center justify-center rounded-full active:opacity-80"
          style={{ width: 42, height: 42, backgroundColor: c.accent, opacity: empty ? 0.45 : 1 }}
        >
          <SendHorizontal size={18} strokeWidth={1.8} color={c.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}
