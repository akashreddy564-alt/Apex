import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert } from 'react-native';

import { useAuth } from '@/hooks/useAuth';
import { apiError } from '@/lib/apiError';
import { threadRoot, withCommentLike, withoutThread } from '@/lib/commentThreads';
import {
  addGameComment,
  deleteGameComment,
  fetchGameComments,
  fetchGamePosts,
  setGameCommentLiked,
  setGameLiked,
  type GameComment,
  type GamePost,
} from '@/lib/gamePosts';

const POSTS = ['gamePosts'] as const;
type Ref = Pick<GamePost, 'id' | 'ownerId' | 'game' | 'day'>;

/**
 * Shared Switchback results for the Home feed. Quietly empty when the server
 * doesn't have game posts yet, so the feed never breaks over them.
 */
export function useGamePosts() {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const query = useQuery({
    queryKey: [...POSTS, uid],
    queryFn: () => fetchGamePosts().catch(() => [] as GamePost[]),
    enabled: uid !== null,
    staleTime: 60_000,
  });
  return { posts: query.data ?? [], refetch: query.refetch };
}

function patch(client: ReturnType<typeof useQueryClient>, id: string, change: (post: GamePost) => GamePost) {
  client.setQueriesData<GamePost[]>({ queryKey: POSTS }, (list) => list?.map((post) => (post.id === id ? change(post) : post)));
}

/** Like or unlike a game post, shown at once and rolled back if the server refuses. */
export function useGameLike() {
  const client = useQueryClient();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const flip = (id: string, liked: boolean) =>
    patch(client, id, (post) => ({ ...post, liked, likeCount: Math.max(0, post.likeCount + (liked ? 1 : -1)) }));
  const mutation = useMutation<void, Error, { post: GamePost; liked: boolean }>({
    mutationFn: ({ post, liked }) => setGameLiked(post, uid as string, liked),
    onMutate: ({ post, liked }) => flip(post.id, liked),
    onError: (error, { post, liked }) => {
      flip(post.id, !liked);
      Alert.alert('Couldn’t update your like', apiError(error).message);
    },
  });
  return (post: GamePost) => {
    if (!uid) return;
    mutation.mutate({ post, liked: !post.liked });
  };
}

export type ShownGameComment = GameComment & { pending?: boolean };

export function useGameComments(post: Ref | null) {
  const client = useQueryClient();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const key = ['gameComments', post?.id ?? null] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: () => fetchGameComments(post as Ref),
    enabled: post !== null && uid !== null,
  });
  const bump = (delta: number) => {
    if (post) patch(client, post.id, (p) => ({ ...p, commentCount: Math.max(0, p.commentCount + delta) }));
  };

  const add = useMutation<void, Error, { body: string; localId: string; replyTo?: ShownGameComment }>({
    mutationFn: ({ body, replyTo }) => addGameComment(post as Ref, uid as string, body, replyTo?.id ?? null),
    onMutate: ({ body, localId, replyTo }) => {
      const me = client.getQueryData<{ username: string; display_name: string; avatar_path?: string | null } | null>([
        'profile',
        uid,
      ]);
      client.setQueryData<ShownGameComment[]>(key, (list) => [
        ...(list ?? []),
        {
          id: localId,
          userId: uid as string,
          username: me?.username ?? 'you',
          displayName: me?.display_name ?? 'You',
          avatarPath: me?.avatar_path ?? null,
          body,
          createdAt: new Date().toISOString(),
          isMine: true,
          parentId: replyTo ? threadRoot(replyTo) : null,
          likeCount: 0,
          liked: false,
          pending: true,
        },
      ]);
      bump(1);
    },
    onError: (error, { localId }) => {
      client.setQueryData<ShownGameComment[]>(key, (list) => list?.filter((row) => row.id !== localId));
      bump(-1);
      Alert.alert('Couldn’t post your comment', apiError(error).message);
    },
    onSettled: () => void client.invalidateQueries({ queryKey: key }),
  });
  // Deleting a comment takes its replies with it, so the count drops by all of them.
  const remove = useMutation<void, Error, string, { before: ShownGameComment[] | undefined; gone: number }>({
    mutationFn: (id) => deleteGameComment(id),
    onMutate: (id) => {
      const before = client.getQueryData<ShownGameComment[]>(key);
      client.setQueryData<ShownGameComment[]>(key, (list) => withoutThread(list, id));
      const gone = (before?.length ?? 0) - withoutThread(before, id).length;
      bump(-gone);
      return { before, gone };
    },
    onError: (error, _id, context) => {
      client.setQueryData(key, context?.before);
      bump(context?.gone ?? 0);
      Alert.alert('Couldn’t delete the comment', apiError(error).message);
    },
  });

  const like = useMutation<void, Error, { id: string; liked: boolean }>({
    mutationFn: ({ id, liked }) => setGameCommentLiked(id, uid as string, liked),
    // One at a time, so a quick like then unlike lands in that order.
    scope: { id: 'comment-like' },
    onMutate: ({ id, liked }) => void client.setQueryData<ShownGameComment[]>(key, (list) => withCommentLike(list, id, liked)),
    onError: (error, { id, liked }) => {
      client.setQueryData<ShownGameComment[]>(key, (list) => withCommentLike(list, id, !liked));
      Alert.alert('Couldn’t update your like', apiError(error).message);
    },
  });

  return {
    uid,
    comments: (query.data ?? []) as ShownGameComment[],
    loading: post !== null && uid !== null && query.isPending,
    error: query.error ? apiError(query.error).message : null,
    add: (body: string, replyTo?: ShownGameComment) => {
      if (!body.trim() || !uid || !post) return;
      add.mutate({ body: body.trim(), localId: `local-${Date.now()}`, replyTo });
    },
    /** Likes it, or takes your like back. */
    like: (comment: ShownGameComment) => {
      if (uid && !comment.pending) like.mutate({ id: comment.id, liked: !comment.liked });
    },
    remove: (id: string) => remove.mutate(id),
  };
}
