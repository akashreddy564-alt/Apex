import * as Linking from 'expo-linking';
import { useEffect, useRef } from 'react';

import { useAuth } from '@/hooks/useAuth';
import { georgiaFromUrl } from '@/lib/georgiaList';
import { supabase } from '@/lib/supabase';
import { useGeorgia } from '@/stores/georgiaStore';

/**
 * "Open my list in Apex" on hikeapex.com/georgia (`apex://georgia?l=…&t=…`).
 * The list is kept on the phone, so someone new still has it after setup and
 * sign-in: Home shows it until it's added or dismissed. Once there's an account,
 * the server counts that the list reached Apex, and nothing else.
 */
export function useGeorgiaLinks() {
  const url = Linking.useLinkingURL();
  const { session } = useAuth();
  const uid = session?.user.id ?? null;
  const claim = useGeorgia((s) => s.claim);
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const list = georgiaFromUrl(url);
    if (!list || handled.current === url) return;
    handled.current = url;
    useGeorgia.getState().remember(list);
  }, [url]);

  useEffect(() => {
    if (!uid || !claim || !supabase) return;
    // Offline: it stays, and goes at the next launch.
    void supabase.rpc('claim_ballot', { p_token: claim }).then(({ error }) => {
      if (!error && useGeorgia.getState().claim === claim) useGeorgia.getState().clearClaim();
    });
  }, [claim, uid]);
}
