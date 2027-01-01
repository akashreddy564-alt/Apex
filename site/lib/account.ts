/** The app's own account rules (lib/age.ts, lib/username.ts, lib/legal.ts), so a web account is the same account. */
export const MIN_AGE = 13;
export const TERMS_VERSION = "2026-12-31";

/** Whether someone has agreed to these terms or newer ones. The app can be ahead of the site. */
export function termsCurrent(p: { terms_accepted_at: string | null; terms_version: string | null } | null | undefined): boolean {
  return !!p?.terms_accepted_at && (p.terms_version ?? "") >= TERMS_VERSION;
}

export function oldEnough(birthYear: number, thisYear: number): boolean {
  return Number.isInteger(birthYear) && thisYear - birthYear >= MIN_AGE && thisYear - birthYear <= 100;
}

export function normalizeUsername(input: string): string {
  return input.trim().replace(/^@+/, "").toLowerCase();
}

export function usernameProblem(input: string): string | null {
  const name = normalizeUsername(input);
  if (name.length < 3) return "Usernames need at least 3 characters.";
  if (name.length > 20) return "Usernames can have at most 20 characters.";
  if (!/^[a-z0-9_]+$/.test(name)) return "Usernames can only use letters, numbers and underscores.";
  return null;
}

export function displayNameProblem(input: string): string | null {
  const name = input.trim();
  if (!name) return "Add your name.";
  if (name.length > 40) return "Names can have at most 40 characters.";
  return null;
}

export function suggestUsername(from: string): string {
  const cleaned = from
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 20);
  return cleaned.length >= 3 ? cleaned : "";
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts.slice(0, 1);
  return letters.map((p) => Array.from(p ?? "")[0] ?? "").join("").toUpperCase();
}

/** Where to go after signing in: only ever a page of this site. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !/^\/[^\s\\]*$/.test(next)) return "/dashboard";
  // Read it the way a browser will: "/.//elsewhere" turns into "//elsewhere".
  const site = "https://this.site";
  const url = URL.canParse(next, site) ? new URL(next, site) : null;
  if (!url || url.origin !== site || url.pathname.startsWith("//") || url.pathname.startsWith("/sign-in")) return "/dashboard";
  return url.pathname + url.search + url.hash;
}
