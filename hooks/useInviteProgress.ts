import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/hooks/useAuth';
import { friendshipsKey } from '@/hooks/useFriends';
import { claimInviter, fetchInviteProgress, fetchInviteToken, rotateInviteToken } from '@/lib/inviteRemote';
import { NO_PROGRESS, type InviteProgress } from '@/lib/invites';

export const inviteProgressKey = (uid: string | null) => ['inviteProgress', uid] as const;

/**
 * Your invite rewards, read from the server. Signed out (or before migration
 * 039) it's zero, so every reward shows locked.
 */
export function useInviteProgress(): { progress: InviteProgress; loading: boolean; signedIn: boolean } {
  const { session, ready } = useAuth();
  const uid = session?.user.id ?? null;
  const query = useQuery({
    queryKey: inviteProgressKey(uid),
    queryFn: fetchInviteProgress,
    enabled: uid !== null,
    staleTime: 60_000,
  });
  // Loading until the session is known too: a signed-in phone starts with no
  // session for a moment, and screens shouldn't decide on "0 friends" then.
  // isLoading (not isPending): offline with nothing cached settles on zero.
  return { progress: query.data ?? NO_PROGRESS, loading: !ready || (uid !== null && query.isLoading), signedIn: uid !== null };
}

export const inviteTokenKey = (uid: string | null) => ['inviteToken', uid] as const;

/** A new link: the old one stops making friends. */
export function useResetInviteLink() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  return useMutation({
    mutationFn: rotateInviteToken,
    onSuccess: (token) => queryClient.setQueryData(inviteTokenKey(uid), token),
  });
}

/** Your invite link's secret, for the share link and QR. Null signed out or before 039. */
export function useInviteToken(): string | null {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const query = useQuery({
    queryKey: inviteTokenKey(uid),
    queryFn: fetchInviteToken,
    enabled: uid !== null,
    staleTime: Infinity,
  });
  return query.data ?? null;
}

/** "Who invited you?": names them, and refreshes friends and the badge. */
export function useClaimInviter() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  return useMutation({
    mutationFn: claimInviter,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: friendshipsKey(uid) });
      void queryClient.invalidateQueries({ queryKey: inviteProgressKey(uid) });
    },
  });
}
