"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/** Apex's server, with the same public key the app ships with. Row rules there decide who sees what. */
export function supabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Accounts aren’t set up on this copy of the site.");
  client = createClient(url, key, { auth: { flowType: "pkce" } });
  return client;
}

/** What went wrong, in words a hiker can act on. */
export function plain(error: unknown): string {
  const e = (error ?? {}) as { message?: string; code?: string; status?: number };
  const text = e.message ?? "";
  if (/failed to fetch|networkerror|load failed|network request/i.test(text)) return "You’re offline, or Apex can’t be reached. Check your connection and try again.";
  if (e.status === 429 || e.code === "P0429" || /rate limit|too many|slow down/i.test(text)) return "That’s a lot of tries. Wait a few minutes, then try again.";
  if (/jwt|not signed in/i.test(text)) return "You’ve been signed out. Sign in again to carry on.";
  if (e.code === "57014") return "That took too long. Try again.";
  // Messages written for people come from our own functions (P0001). The rest are for us.
  if (e.code === "P0001" && text) return /[.!?]$/.test(text) ? text : `${text}.`;
  return "Something went wrong. Try again.";
}

export async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(name, args);
  if (error) throw error;
  return data as T;
}

/** A picture kept on Apex's server, or null. */
export function pictureUrl(bucket: "avatars" | "club-images", path: string | null | undefined): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return base && path ? `${base.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/${path}` : null;
}
