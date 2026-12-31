/** Comment threads, one level deep. Pure, so it runs under node tests. */

export interface ThreadRow {
  id: string;
  /** The comment this answers. Missing on lists saved before replies existed. */
  parentId?: string | null;
}

export interface Thread<T extends ThreadRow> {
  comment: T;
  replies: T[];
}

/** Comments with their replies under them, in the order given. A reply whose comment is hidden (a block) is hidden too. */
export function threadComments<T extends ThreadRow>(list: readonly T[]): Thread<T>[] {
  const threads = new Map<string, Thread<T>>();
  for (const comment of list) if (!comment.parentId) threads.set(comment.id, { comment, replies: [] });
  for (const comment of list) if (comment.parentId) threads.get(comment.parentId)?.replies.push(comment);
  return [...threads.values()];
}

/** The top comment of the thread a reply to `comment` joins. */
export function threadRoot(comment: ThreadRow): string {
  return comment.parentId || comment.id;
}

/** Without a comment and its replies, as the server deletes them. */
export function withoutThread<T extends ThreadRow>(list: readonly T[] | undefined, id: string): T[] {
  return (list ?? []).filter((comment) => comment.id !== id && comment.parentId !== id);
}

/** One comment liked or unliked; the same list if nothing changes. */
export function withCommentLike<T extends ThreadRow & { liked?: boolean; likeCount?: number }>(
  list: readonly T[] | undefined,
  id: string,
  liked: boolean,
): T[] {
  return (list ?? []).map((comment) =>
    comment.id !== id || Boolean(comment.liked) === liked
      ? comment
      : { ...comment, liked, likeCount: Math.max(0, (comment.likeCount ?? 0) + (liked ? 1 : -1)) },
  );
}
