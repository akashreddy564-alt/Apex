import { apiError } from '@/lib/apiError';
import { mapGamePost, type GamePost } from '@/lib/gamePostRules';
import { LIMITS, sanitizeText } from '@/lib/sanitize';
import { supabase } from '@/lib/supabase';

export * from '@/lib/gamePostRules';

function client() {
  if (!supabase) throw new Error('Posts need the online version of Apex.');
  return supabase;
}

/** Switchback results from you and the people you follow, newest first. */
export async function fetchGamePosts(before: string | null = null, maxRows = 30): Promise<GamePost[]> {
  const { data, error } = await client().rpc('game_posts', { before, max_rows: maxRows });
  if (error) throw apiError(error);
  return ((data ?? []) as Record<string, unknown>[])
    .map(mapGamePost)
    .filter((post): post is GamePost => post !== null);
}

export async function setGameLiked(post: Pick<GamePost, 'ownerId' | 'game' | 'day'>, userId: string, liked: boolean) {
  const table = client().from('daily_result_likes');
  const { error } = liked
    ? await table.upsert(
        { owner_id: post.ownerId, game: post.game, puzzle_date: post.day, user_id: userId },
        { onConflict: 'owner_id,game,puzzle_date,user_id', ignoreDuplicates: true },
      )
    : await table
        .delete()
        .eq('owner_id', post.ownerId)
        .eq('game', post.game)
        .eq('puzzle_date', post.day)
        .eq('user_id', userId);
  if (error) throw apiError(error);
}

export interface GameComment {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  body: string;
  createdAt: string;
  isMine: boolean;
  /** The top comment of the thread this reply is in. */
  parentId?: string | null;
  likeCount?: number;
  liked?: boolean;
}

export async function fetchGameComments(post: Pick<GamePost, 'ownerId' | 'game' | 'day'>): Promise<GameComment[]> {
  const { data, error } = await client().rpc('game_post_comments', {
    owner: post.ownerId,
    game_name: post.game,
    day: post.day,
  });
  if (error) throw apiError(error);
  return ((data ?? []) as Record<string, unknown>[]).map((row) => {
    const username = String(row.username ?? 'someone');
    return {
      id: String(row.id),
      userId: String(row.user_id),
      username,
      displayName: typeof row.display_name === 'string' && row.display_name ? row.display_name : username,
      avatarPath: typeof row.avatar_path === 'string' ? row.avatar_path : null,
      body: String(row.body ?? ''),
      createdAt: String(row.created_at ?? ''),
      isMine: row.is_mine === true,
      parentId: typeof row.parent_id === 'string' ? row.parent_id : null,
      likeCount: Number(row.like_count ?? 0),
      liked: row.liked === true,
    };
  });
}

export async function addGameComment(post: Pick<GamePost, 'ownerId' | 'game' | 'day'>, userId: string, body: string, replyTo: string | null = null) {
  const text = sanitizeText(body, LIMITS.comment);
  if (!text) return;
  const { error } = await client()
    .from('daily_result_comments')
    .insert({ owner_id: post.ownerId, game: post.game, puzzle_date: post.day, user_id: userId, body: text, ...(replyTo ? { parent_id: replyTo } : {}) });
  if (error) throw apiError(error);
}

export async function setGameCommentLiked(commentId: string, userId: string, liked: boolean) {
  const table = client().from('daily_result_comment_likes');
  const { error } = liked
    ? await table.upsert({ comment_id: commentId, user_id: userId }, { onConflict: 'comment_id,user_id', ignoreDuplicates: true })
    : await table.delete().eq('comment_id', commentId).eq('user_id', userId);
  if (error) throw apiError(error);
}

export async function deleteGameComment(id: string) {
  const { error } = await client().from('daily_result_comments').delete().eq('id', id);
  if (error) throw apiError(error);
}
