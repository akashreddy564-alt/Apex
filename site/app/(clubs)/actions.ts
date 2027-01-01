"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";

import { displayNameProblem, normalizeUsername, oldEnough, safeNext, TERMS_VERSION, usernameProblem } from "@/lib/account";
import type { Answer, Ask, Do } from "@/lib/club";
import { ASKS, DOES } from "@/lib/clubCalls";
import { plain } from "@/lib/plain";
import { db, who } from "@/lib/server/apex";

const CLOSED = "Clubs aren’t available on this copy of Apex.";
const failed = (error: unknown): Answer<never> => ({ ok: false, message: plain(error) });

/** Calls one named function in the database, with only the arguments it takes. It checks who is asking. */
async function call(list: Record<string, readonly string[]>, name: string, args: unknown): Promise<Answer<unknown>> {
  const takes = Object.hasOwn(list, name) ? list[name] : undefined;
  if (!takes || !args || typeof args !== "object") return { ok: false, message: "Something went wrong. Try again." };
  const client = await db();
  if (!client) return { ok: false, message: CLOSED };
  const { data: user } = await client.auth.getUser();
  if (!user.user) return { ok: false, message: "You’ve been signed out. Sign in again to carry on.", out: true };
  const { data, error } = await client.rpc(name, Object.fromEntries(Object.entries(args).filter(([k]) => takes.includes(k))));
  return error ? failed(error) : { ok: true, data };
}

/** Changes something, then draws the page again with the change in it. */
export async function act(name: Do, args: Record<string, unknown>): Promise<Answer<unknown>> {
  const answer = await call(DOES, name, args);
  if (answer.ok) refresh();
  return answer;
}

/** Looks something up without drawing the page again. */
export async function ask(name: Ask, args: Record<string, unknown>): Promise<Answer<unknown>> {
  return call(ASKS, name, args);
}

// ---------------------------------------------------------------------------
// Signing in
// ---------------------------------------------------------------------------
/** Where a sign-in comes back to: this site, as the browser itself named it. Next has checked it matches. */
async function back(next: string): Promise<string> {
  const origin = (await headers()).get("origin");
  return `${origin}/auth/callback?next=${encodeURIComponent(safeNext(next))}`;
}

export async function sendCode(email: string, next: string): Promise<Answer<null>> {
  const to = String(email).trim().toLowerCase();
  if (to.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to)) return { ok: false, message: "That doesn’t look like an email address." };
  const client = await db();
  if (!client) return { ok: false, message: CLOSED };
  const { error } = await client.auth.signInWithOtp({ email: to, options: { emailRedirectTo: await back(next) } });
  return error ? failed(error) : { ok: true, data: null };
}

export async function checkCode(email: string, code: string): Promise<Answer<null>> {
  const client = await db();
  if (!client) return { ok: false, message: CLOSED };
  const token = String(code).replace(/\D/g, "");
  if (token.length < 6 || token.length > 10) return { ok: false, message: "Type the whole code from the email." };
  const { error } = await client.auth.verifyOtp({ email: String(email).trim().toLowerCase(), token, type: "email" });
  if (error) return error.code === "otp_expired" || error.status === 403 ? { ok: false, message: "That code isn’t right, or it has expired. Check it, or ask for a new one." } : failed(error);
  refresh();
  return { ok: true, data: null };
}

export async function goTo(provider: "google" | "apple", next: string): Promise<Answer<string>> {
  const client = await db();
  if (!client) return { ok: false, message: CLOSED };
  if (provider !== "google" && provider !== "apple") return { ok: false, message: "Something went wrong. Try again." };
  const { data, error } = await client.auth.signInWithOAuth({ provider, options: { redirectTo: await back(next), skipBrowserRedirect: true } });
  return error || !data.url ? failed(error) : { ok: true, data: data.url };
}

/** The page reloads afterwards, so nothing of this person's stays in the browser's memory. */
export async function signOut(everywhere = false): Promise<Answer<null>> {
  const client = await db();
  const { error } = (await client?.auth.signOut({ scope: everywhere ? "global" : "local" })) ?? { error: null };
  return error && everywhere ? failed(error) : { ok: true, data: null };
}

// ---------------------------------------------------------------------------
// The account itself
// ---------------------------------------------------------------------------
export type Wrong = { name?: string | null; username?: string | null; year?: string | null; terms?: string | null; all?: string };

/** Makes or changes the profile the app shares. `year` is checked and not kept. */
export async function saveProfile(p: { name: string; username: string; year?: string; agreed?: boolean }): Promise<{ ok: boolean; wrong: Wrong }> {
  const me = await who();
  const client = await db();
  if (!client || (me.state !== "in" && me.state !== "setup")) return { ok: false, wrong: { all: "You’ve been signed out. Sign in again to carry on." } };
  const fresh = me.state === "setup";
  const thisYear = new Date().getFullYear();
  const year = Number(p.year);
  const wrong: Wrong = {
    name: displayNameProblem(String(p.name)),
    username: usernameProblem(String(p.username)),
    year: !fresh ? null : !/^\d{4}$/.test(String(p.year)) || year > thisYear || year < thisYear - 100 ? "Type the year you were born, like 1998." : oldEnough(year, thisYear) ? null : "You can’t make an Apex account right now.",
    terms: fresh && p.agreed !== true ? "Agree to the terms to continue." : null,
  };
  if (Object.values(wrong).some(Boolean)) return { ok: false, wrong };
  const now = new Date().toISOString();
  const row = { username: normalizeUsername(p.username), display_name: p.name.trim(), updated_at: now };
  const { error } = fresh
    ? await client.from("profiles").upsert({ id: me.user.id, ...row, terms_accepted_at: now, terms_version: TERMS_VERSION })
    : await client.from("profiles").update(row).eq("id", me.profile.id);
  if (error) return { ok: false, wrong: error.code === "23505" ? { username: "That username is taken. Try another." } : { all: plain(error) } };
  refresh();
  return { ok: true, wrong: {} };
}

/** Someone whose account is older than today's terms agrees once more. */
export async function agree(): Promise<Answer<null>> {
  const me = await who();
  const client = await db();
  if (!client || me.state !== "setup" || !me.profile) return { ok: false, message: "You’ve been signed out. Sign in again to carry on." };
  const now = new Date().toISOString();
  const { error } = await client.from("profiles").update({ terms_accepted_at: now, terms_version: TERMS_VERSION, updated_at: now }).eq("id", me.profile.id);
  if (error) return failed(error);
  refresh();
  return { ok: true, data: null };
}

/** The same as in the app: stored pictures first, since the database can't delete files, then everything else. */
export async function deleteAccount(): Promise<Answer<null>> {
  const client = await db();
  const { data } = (await client?.auth.getUser()) ?? { data: { user: null } };
  if (!client || !data.user) return { ok: false, message: "You’ve been signed out. Sign in again to carry on." };
  const providers: unknown = data.user.app_metadata?.providers;
  if (Array.isArray(providers) && providers.includes("apple")) return { ok: false, message: "Delete this account in the Apex app on your iPhone. It also has to disconnect Sign in with Apple, which can’t be done here." };
  try {
    for (const name of ["avatars", "hike-photos"]) {
      const bucket = client.storage.from(name);
      for (;;) {
        const { data: files, error } = await bucket.list(data.user.id, { limit: 100 });
        if (error) throw error;
        const paths = (files ?? []).filter((f) => f.id).map((f) => `${data.user.id}/${f.name}`);
        if (!paths.length) break;
        const removed = await bucket.remove(paths);
        if (removed.error) throw removed.error;
        // Nothing went: stop, or this would go round forever.
        if (!removed.data?.length) throw new Error("photos stayed");
      }
    }
    const { error } = await client.rpc("delete_own_account");
    if (error) throw error;
  } catch (error) {
    return failed(error);
  }
  await client.auth.signOut({ scope: "local" });
  return { ok: true, data: null };
}
