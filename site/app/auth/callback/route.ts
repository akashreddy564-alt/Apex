import { NextResponse, type NextRequest } from "next/server";

import { safeNext } from "@/lib/account";
import { db } from "@/lib/server/apex";

/**
 * Where Google, Apple and emailed links come back to. The code is good once and
 * only in the browser that asked for it, whose cookie holds the other half.
 */
export async function GET(request: NextRequest) {
  const asked = request.nextUrl.searchParams;
  const next = safeNext(asked.get("next"));
  const code = asked.get("code");
  const client = await db();
  let why = asked.get("error") === "access_denied" && !asked.has("error_code") ? "stopped" : "link";
  if (client && code) {
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, request.nextUrl.origin), 303);
    why = error.name === "AuthRetryableFetchError" ? "offline" : "link";
  }
  const back = new URL("/sign-in", request.nextUrl.origin);
  back.searchParams.set("next", next);
  back.searchParams.set("why", why);
  return NextResponse.redirect(back, 303);
}
