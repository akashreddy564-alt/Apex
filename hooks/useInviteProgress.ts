import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/hooks/useAuth';
import { friendshipsKey } from '@/hooks/useFriends';
import { claimInviter, fetchInviteProgress } from '@/lib/inviteRemote';
import { NO_PROGRESS, type InviteProgress } from '@/lib/invites';

export const inviteProgressKey = (uid: string | null) => ['inviteProgress', uid] as const;

/**
 * Your invite rewards, read from the server. Signed out (or before migration
 * 039) it's zero, so every reward shows locked.
 */
export function useInviteProgress(): { progress: InviteProgress; loading: boolean; signedIn: boolean } {
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const query = useQuery({
    queryKey: inviteProgressKey(uid),
    queryFn: fetchInviteProgress,
    enabled: uid !== null,
    staleTime: 60_000,
  });
  return { progress: query.data ?? NO_PROGRESS, loading: uid !== null && query.isPending, signedIn: uid !== null };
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
