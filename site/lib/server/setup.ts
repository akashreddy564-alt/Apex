import type { CookieOptions } from "@supabase/ssr";

/**
 * Clubs are off unless this copy of the site says otherwise. Without the
 * server's address there is nothing to show, and nothing stands in for it.
 */
export function clubsSetup(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return process.env.CLUBS_ENABLED === "1" && url && key ? { url, key } : null;
}

/** Scripts on the page can't read the session. Only the local test server goes without https. */
export const cookieRules = (url: string): CookieOptions => ({ httpOnly: true, sameSite: "lax", path: "/", secure: !/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(`${url}/`) });
