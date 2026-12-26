"use client";

import type { Session } from "@supabase/supabase-js";
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { termsCurrent } from "./account";
import { supabase } from "./supabase";

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  terms_accepted_at: string | null;
  terms_version: string | null;
}

interface Account {
  /** loading: not known yet. setup: signed in, no profile (or today's terms aren't agreed to). */
  state: "loading" | "out" | "setup" | "in" | "broken";
  session: Session | null;
  profile: Profile | null;
  /** From a sign-in that came back with an error. */
  notice: string | null;
  setProfile: (p: Profile) => void;
  retry: () => void;
}

const Context = createContext<Account | null>(null);
export const PROFILE_COLUMNS = "id,username,display_name,avatar_path,terms_accepted_at,terms_version";

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [found, setFound] = useState<{ uid: string; row: Profile | null } | null>(null);
  const [broken, setBroken] = useState(false);
  const [tries, setTries] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let auth;
    try {
      auth = supabase().auth;
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- only known in the browser
      setBroken(true);
      return;
    }
    // Google or an emailed link can come back with an error in the address.
    const back = new URLSearchParams(window.location.search + window.location.hash.replace("#", "&"));
    if (back.has("error_description") || back.has("error")) {
      setNotice(back.get("error") === "access_denied" && !back.has("error_code") ? null : "That sign-in link didn’t work. It may have expired. Try again below.");
      window.history.replaceState(null, "", window.location.pathname);
    }
    const { data } = auth.onAuthStateChange((_event, next) => setSession((now) => (now && next && now.user.id === next.user.id ? now : next)));
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = session?.user.id;
  useEffect(() => {
    if (!uid) return;
    let live = true;
    supabase()
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .eq("id", uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!live) return;
        setBroken(!!error);
        if (!error) setFound({ uid, row: data as Profile | null });
      });
    return () => {
      live = false;
    };
  }, [uid, tries]);

  const retry = useCallback(() => {
    setBroken(false);
    setTries((n) => n + 1);
  }, []);
  const setProfile = useCallback((row: Profile) => setFound({ uid: row.id, row }), []);
  // One left over from the last person signed in here never counts.
  const mine = found && found.uid === uid ? found.row : undefined;
  const value = useMemo<Account>(() => {
    const state = broken ? "broken" : session === undefined ? "loading" : session === null ? "out" : mine === undefined ? "loading" : termsCurrent(mine) ? "in" : "setup";
    return { state, session: session ?? null, profile: mine ?? null, notice, setProfile, retry };
  }, [broken, session, mine, notice, setProfile, retry]);

  return <Context value={value}>{children}</Context>;
}

export function useAccount(): Account {
  const account = use(Context);
  if (!account) throw new Error("useAccount needs SessionProvider");
  return account;
}
