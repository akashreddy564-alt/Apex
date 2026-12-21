import {
  mapFriendship,
  usernamePrefixPattern,
  type Friendship,
  type PersonSummary,
} from '@/lib/friendRules';
import { supabase } from '@/lib/supabase';
import { apiError } from '@/lib/apiError';

export * from '@/lib/friendRules';

function client() {
  if (!supabase) throw new Error('Friends need the online version of Apex.');
  return supabase;
}

export async function fetchFriendships(): Promise<Friendship[]> {
  const { data, error } = await client().rpc('my_friendships');
  if (error) throw apiError(error);
  return ((data ?? []) as Record<string, unknown>[])
    .map(mapFriendship)
    .filter((row): row is Friendship => row !== null);
}

/**
 * People by first name, last name or username (054's search_people): "naveen"
 * finds Naveen Reddy even when he's @navreddy, and a near miss still lands.
 * Before 054 is applied it falls back to the old username-prefix search.
 */
export async function searchPeople(query: string, myId: string): Promise<PersonSummary[]> {
  const term = query.trim();
  if (!term) return [];
  const { data, error } = await client().rpc('search_people', { q: term, max_rows: 20 });
  if (!error) return ((data ?? []) as PersonSummary[]).filter((p) => p.id !== myId);
  if (error.code !== 'PGRST202' && error.code !== '42883') throw apiError(error);

  const pattern = usernamePrefixPattern(term);
  if (!pattern) return [];
  const old = await client()
    .from('profiles')
    .select('id, username, display_name, avatar_path')
    .like('username', pattern)
    .neq('id', myId)
    .order('username')
    .limit(20);
  if (old.error) throw apiError(old.error);
  return (old.data ?? []) as PersonSummary[];
}

export async function fetchPerson(id: string): Promise<PersonSummary | null> {
  const query = (columns: string) => client().from('profiles').select(columns).eq('id', id).maybeSingle();
  let { data, error } = await query('id, username, display_name, avatar_path');
  // Before migration 033 there's no photo column; load the page without it.
  if (error?.code === '42703') ({ data, error } = await query('id, username, display_name'));
  if (error) throw apiError(error);
  return (data as unknown as PersonSummary | null) ?? null;
}

export async function fetchFriendCount(id: string): Promise<number> {
  const { data, error } = await client().rpc('friend_count', { person: id });
  if (error) throw apiError(error);
  return typeof data === 'number' ? data : Number(data ?? 0);
}

/** 'requested', 'accepted' (they'd already asked you) or 'friends'. */
export async function sendFriendRequest(target: string): Promise<string> {
  const { data, error } = await client().rpc('send_friend_request', { target });
  if (error) throw apiError(error);
  return String(data);
}

export async function respondToRequest(requester: string, accept: boolean): Promise<void> {
  const { error } = await client().rpc('respond_friend_request', { requester, accept });
  if (error) throw apiError(error);
}

/** Unfriend, or cancel a request you sent. */
export async function removeFriend(other: string): Promise<void> {
  const { error } = await client().rpc('remove_friend', { other });
  if (error) throw apiError(error);
}

/** Opens Apex on that person's page. Uses the app's own link scheme until universal links exist. */
export function friendInvitePath(id: string): string {
  return `/friend/${id}`;
}
