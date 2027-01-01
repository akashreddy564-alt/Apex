import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";

import { termsCurrent } from "../account";
import { plain } from "../plain";
import { clubsSetup, cookieRules } from "./setup";

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  terms_accepted_at: string | null;
  terms_version: string | null;
}
export const PROFILE_COLUMNS = "id,username,display_name,avatar_path,terms_accepted_at,terms_version";

export interface Me {
  state: "in";
  profile: Profile;
  email: string;
  /** False while clubs are switched off in the database. Leaving and deleting still work. */
  on: boolean;
}
type Who =
  /** This copy of the site has no clubs: the switch is off, or it isn't set up. */
  | { state: "closed" | "broken" | "out" }
  | { state: "setup"; user: Pick<User, "id">; name: string; profile: Profile | null }
  | Me;

/** A client for this request alone, holding this visitor's own session. Never kept or shared. */
export async function db(): Promise<SupabaseClient | null> {
  const setup = clubsSetup();
  if (!setup) return null;
  // Only ever for someone actually asking: never drawn ahead of time.
  await connection();
  const jar = await cookies();
  return createServerClient(setup.url, setup.key, {
    cookieOptions: cookieRules(setup.url),
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (all) => {
        try {
          all.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          // A page can't set cookies. proxy.ts has already renewed the session for it.
        }
      },
    },
  });
}

/** Who is asking, as Supabase answers it: the cookie's own word is never taken. Once per request. */
export const who = cache(async (): Promise<Who> => {
  const client = await db();
  if (!client) return { state: "closed" };
  const { data, error } = await client.auth.getUser();
  if (!data.user) return { state: error && (error.status ?? 0) >= 500 ? "broken" : error?.name === "AuthRetryableFetchError" ? "broken" : "out" };
  const [row, on] = await Promise.all([client.from("profiles").select(PROFILE_COLUMNS).eq("id", data.user.id).maybeSingle(), client.rpc("clubs_enabled")]);
  if (row.error || on.error) return { state: "broken" };
  const profile = row.data as Profile | null;
  if (!termsCurrent(profile)) return { state: "setup", user: { id: data.user.id }, name: String(data.user.user_metadata?.full_name ?? "").slice(0, 40), profile };
  return { state: "in", profile: profile!, email: data.user.email ?? "", on: on.data === true };
});

/** Reads something as the visitor. The database decides what they may see. */
export async function read<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const client = await db();
  if (!client) throw new Error("closed");
  const { data, error } = await client.rpc(name, args);
  // Said for a person, and never logged with what was asked for.
  if (error) throw new Error(plain(error));
  return data as T;
}
