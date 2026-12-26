import "server-only";

import type { ClubPage, InvitedTo } from "./clubs";
import type { Outing } from "./outings";

/** What anyone signed out may see, for the title and link preview of a page. */
async function ask<T>(name: string, body: object): Promise<T | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export const publicClub = (slug: string) => ask<ClubPage>("club_page", { p_slug: slug, p_period: "month" });
export const publicInvite = (code: string) => ask<InvitedTo>("club_invite", { p_code: code });
export const publicOuting = (code: string) => ask<Outing>("club_outing", { p_code: code });
