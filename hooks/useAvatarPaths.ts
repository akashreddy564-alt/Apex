import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

/**
 * Profile photos for a set of people, loaded in one query. The feed,
 * comments and lists only carry names, so this fills in their photos.
 * Missing ids map to nothing: the avatar shows initials.
 */
export function useAvatarPaths(ids: readonly string[]): Map<string, string | null> {
  const unique = [...new Set(ids.filter(Boolean))].sort();
  const query = useQuery({
    queryKey: ['avatarPaths', unique.join(',')],
    enabled: supabase !== null && unique.length > 0,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<[string, string | null][]> => {
      const { data, error } = await supabase!.from('profiles').select('id, avatar_path').in('id', unique.slice(0, 200));
      if (error) throw error;
      return ((data ?? []) as { id: string; avatar_path: string | null }[]).map((row) => [row.id, row.avatar_path ?? null]);
    },
  });
  return new Map(query.data ?? []);
}

// Ids asked for in the same moment go to the server together, so a feed of
// fifteen avatars is one request, not fifteen.
let pending: Map<string, ((path: string | null) => void)[]> | null = null;

function flush(batch: Map<string, ((path: string | null) => void)[]>) {
  const ids = [...batch.keys()];
  const settle = (found: Map<string, string | null>) => {
    for (const [id, waiting] of batch) for (const done of waiting) done(found.get(id) ?? null);
  };
  if (!supabase) return settle(new Map());
  void supabase
    .from('profiles')
    .select('id, avatar_path')
    .in('id', ids)
    .then(
      ({ data }) => settle(new Map(((data ?? []) as { id: string; avatar_path: string | null }[]).map((row) => [row.id, row.avatar_path]))),
      () => settle(new Map()),
    );
}

function loadAvatarPath(id: string): Promise<string | null> {
  return new Promise((resolve) => {
    if (!pending) {
      const batch = new Map<string, ((path: string | null) => void)[]>();
      pending = batch;
      setTimeout(() => {
        pending = null;
        flush(batch);
      }, 16);
    }
    const waiting = pending.get(id) ?? [];
    waiting.push(resolve);
    pending.set(id, waiting);
  });
}

/** One person's photo path, batched with every other avatar on screen. */
export function useAvatarPath(id: string | null | undefined): string | null {
  const query = useQuery({
    queryKey: ['avatarPath', id],
    enabled: supabase !== null && Boolean(id),
    staleTime: 5 * 60 * 1000,
    queryFn: () => loadAvatarPath(id as string),
  });
  return query.data ?? null;
}
