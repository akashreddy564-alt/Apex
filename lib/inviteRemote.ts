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

/** Says who invited you. Also makes you friends (server side). */
export async function claimInviter(inviter: string): Promise<ClaimResult> {
  if (!supabase) throw new Error('Invites need the online version of Apex.');
  const { data, error } = await supabase.rpc('claim_inviter', { inviter });
  if (missing(error)) throw new Error('This isn’t ready yet. Try again after the next update.');
  if (error) throw apiError(error);
  return parseClaimResult(data);
}
