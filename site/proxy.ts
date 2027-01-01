import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { clubsSetup, cookieRules } from "@/lib/server/setup";

/**
 * Renews a visitor's session before a page reads it, and keeps these pages out
 * of every cache. It doesn't decide who may see what: each page and action asks
 * Supabase, and the database checks again.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const setup = clubsSetup();
  if (setup && request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
    const client = createServerClient(setup.url, setup.key, {
      cookieOptions: cookieRules(setup.url),
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (all) => {
          all.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          all.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    try {
      await client.auth.getClaims();
    } catch {
      // Apex can't be reached. The page says so.
    }
  }
  response.headers.set("Cache-Control", "private, no-store");
  // Club addresses are never told to the sites they link to.
  response.headers.set("Referrer-Policy", "same-origin");
  response.headers.set("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  if (request.nextUrl.pathname !== "/clubs") response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = { matcher: ["/clubs/:path*", "/dashboard", "/rankings", "/import", "/settings", "/sign-in", "/auth/:path*"] };
