import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { fetchInviteProgress } from '@/lib/inviteRemote';
import { canClaimInviter, inviteFromUrl } from '@/lib/invites';
import { fetchProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';
import { useInvites } from '@/stores/inviteStore';

/**
 * Invite links (`apex://friend/<id>?t=<token>`, from the site's "Open in Apex"). The
 * inviter is remembered so "Who invited you?" starts with them after sign-up.
 * Someone who signed up first and opened the link after (the site tells new
 * people to come back and tap it) gets the question straight away, if they're
 * in their first 14 days and haven't named anyone.
 */
export function useInviteLinks() {
  const url = Linking.useLinkingURL();
  const router = useRouter();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const invite = inviteFromUrl(url);
    if (!invite || handled.current === url) return;
    handled.current = url;
    void (async () => {
      const session = supabase ? (await supabase.auth.getSession()).data.session : null;
      if (session?.user.id === invite.id) return;
      useInvites.getState().rememberInviter(invite.id, invite.token);
      if (!session || !canClaimInviter(session.user.created_at)) return;
      // No profile yet: the username screen asks next, with this person filled in.
      if (!(await fetchProfile(session.user.id))) return;
      if ((await fetchInviteProgress()).invitedBy) return;
      router.push('/invited-by');
    })().catch(() => undefined);
  }, [router, url]);
}
