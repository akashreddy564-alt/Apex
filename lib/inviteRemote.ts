import { apiError } from '@/lib/apiError';
import { NO_PROGRESS, parseClaimResult, parseInviteProgress, type ClaimResult, type InviteProgress } from '@/lib/invites';
import { supabase } from '@/lib/supabase';

/** Before migration 039 the functions don't exist: read that as no progress, not an error. */
function missing(error: { code?: string } | null): boolean {
  return error?.code === 'PGRST202' || error?.code === '42883';
}

export async function fetchInviteProgress(): Promise<InviteProgress> {
  if (!supabase) return NO_PROGRESS;
  const { data, error } = await supabase.rpc('my_invite_progress');
  if (missing(error)) return NO_PROGRESS;
  if (error) throw apiError(error);
  return parseInviteProgress(data);
}

/** Your invite link's secret. Null before migration 039 (the link still works, as a friend request). */
export async function fetchInviteToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('my_invite_token');
  if (missing(error)) return null;
  if (error) throw apiError(error);
  return typeof data === 'string' ? data : null;
}

/** A new invite token: the old link stops making friends (it still sends a request). */
export async function rotateInviteToken(): Promise<string> {
  if (!supabase) throw new Error('Invites need the online version of Apex.');
  const { data, error } = await supabase.rpc('rotate_invite_token');
  if (missing(error)) throw new Error('This isn’t ready yet. Try again after the next update.');
  if (error) throw apiError(error);
  return String(data);
}

/** Says who invited you. With their link's token you become friends; without it they get a request. */
export async function claimInviter({ inviter, token }: { inviter: string; token: string | null }): Promise<ClaimResult> {
  if (!supabase) throw new Error('Invites need the online version of Apex.');
  const { data, error } = await supabase.rpc('claim_inviter', { inviter, token });
  if (missing(error)) throw new Error('This isn’t ready yet. Try again after the next update.');
  if (error) throw apiError(error);
  return parseClaimResult(data);
}
