import { useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/build/react-navigation/elements';
import { SendHorizontal, Trash2 } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GamePostCard } from '@/components/feed/GamePostCard';
import { useSafetyMenu } from '@/components/safety/useSafetyMenu';
import { Avatar } from '@/components/social/Avatar';
import { SignInGate } from '@/components/social/SignInGate';
import { useColors } from '@/hooks/useColors';
import { useGameComments, useGameLike, useGamePosts, type ShownGameComment } from '@/hooks/useGamePosts';
import { isDateKey } from '@/lib/daily/date';
import { COMMENT_MAX } from '@/lib/feed';
import { gamePostId } from '@/lib/gamePostRules';
import { hikeDayLabel } from '@/lib/postRules';
import { fonts } from '@/theme/tokens';

function Page({ owner, game, day, focus }: { owner: string; game: string; day: string; focus: boolean }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { posts } = useGamePosts();
  const like = useGameLike();
  const safety = useSafetyMenu();
  const id = gamePostId(owner, game, day);
  const post = posts.find((row) => row.id === id) ?? null;
  const ref = useMemo(() => ({ id, ownerId: owner, game, day }), [id, owner, game, day]);
  const { uid, comments, loading, add, remove } = useGameComments(ref);
  const [draft, setDraft] = useState('');
  const input = useRef<TextInput>(null);
  const isOwner = uid === owner;

  const send = () => {
    if (!draft.trim()) return;
    add(draft);
    setDraft('');
  };
  const confirmDelete = (comment: ShownGameComment) =>
    Alert.alert('Delete this comment?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove(comment.id) },
    ]);

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-bg"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? headerHeight : 0}
    >
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {post ? <GamePostCard post={post} onLike={like} onOpen={() => input.current?.focus()} full /> : null}
        <View className="mt-6 h-px bg-raised" />
        <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 17, marginTop: 16 }}>Comments</Text>
        {!loading && comments.length === 0 ? (
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, marginTop: 8 }}>
            {isOwner ? 'No comments yet.' : post ? `Say something to ${post.displayName.split(/\s+/)[0]}.` : 'No comments yet.'}
          </Text>
        ) : null}
        {comments.map((comment) => {
          const other = comment.userId !== uid;
          return (
            <Pressable
              key={comment.id}
              onLongPress={other ? () => safety({ person: comment.userId, name: comment.displayName }) : undefined}
              disabled={!other}
              accessibilityHint={other ? 'Long press to report or block' : undefined}
              className="flex-row gap-3 py-3"
              style={{ opacity: comment.pending ? 0.55 : 1 }}
            >
              <Avatar name={comment.displayName} path={comment.avatarPath} size={30} />
              <View className="flex-1">
                <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>
                  <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold }}>{comment.displayName}</Text>
                  {'  '}
                  {comment.pending ? 'Sending' : hikeDayLabel(comment.createdAt)}
                </Text>
                <Text style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, marginTop: 2 }}>{comment.body}</Text>
              </View>
              {!comment.pending && (!other || isOwner) ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Delete comment"
                  onPress={() => confirmDelete(comment)}
                  hitSlop={10}
                  style={{ minWidth: 32, alignItems: 'flex-end', paddingTop: 2 }}
                >
                  <Trash2 size={16} strokeWidth={1.6} color={c.fgFaint} />
                </Pressable>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>

      <View className="flex-row items-end gap-2 border-t border-raised bg-bg px-4 pt-2" style={{ paddingBottom: Math.max(insets.bottom, 10) }}>
        <TextInput
          ref={input}
          value={draft}
          onChangeText={setDraft}
          placeholder="Add a comment"
          placeholderTextColor={c.fgFaint}
          autoFocus={focus}
          multiline
          maxLength={COMMENT_MAX}
          accessibilityLabel="Comment"
          className="flex-1 rounded-2xl bg-surface px-4 py-2.5"
          style={{ color: c.fg, fontFamily: fonts.ui, fontSize: 15, maxHeight: 120, minHeight: 42 }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Post comment"
          accessibilityState={{ disabled: !draft.trim() }}
          disabled={!draft.trim()}
          onPress={send}
          className="items-center justify-center rounded-full"
          style={{ width: 42, height: 42, backgroundColor: c.accent, opacity: !draft.trim() ? 0.45 : 1 }}
        >
          <SendHorizontal size={18} strokeWidth={1.8} color={c.onAccent} />
        </Pressable>
      </View>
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
