/** What went wrong, in words a hiker can act on. */
export function plain(error: unknown): string {
  const e = (error ?? {}) as { message?: string; code?: string; status?: number };
  const text = e.message ?? "";
  if (/failed to fetch|fetch failed|networkerror|load failed|network request/i.test(text)) return "You’re offline, or Apex can’t be reached. Check your connection and try again.";
  if (e.status === 429 || e.code === "P0429" || /rate limit|rate_limited|too many|slow down/i.test(text)) return "That’s a lot of tries. Wait a few minutes, then try again.";
  if (/jwt|not signed in/i.test(text)) return "You’ve been signed out. Sign in again to carry on.";
  if (e.code === "57014") return "That took too long. Try again.";
  // Messages written for people come from our own functions (P0001). The rest are for us.
  if (e.code === "P0001" && text) return /[.!?]$/.test(text) ? text : `${text}.`;
  return "Something went wrong. Try again.";
}
