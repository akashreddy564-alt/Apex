export type Step = "opened" | "sign_in_started" | "account_made" | "joined" | "asked" | "import_started" | "import_done" | "import_failed" | "back_7" | "back_30";
export type Via = "invite" | "outing" | "club" | "other";

/** What kind of page this is. The address itself, with its code or club, is never sent. */
export function viaOf(path: string): Via {
  if (path.startsWith("/clubs/join")) return "invite";
  if (path.startsWith("/clubs/new")) return "other";
  return /^\/clubs\/[^/]+\/outings\/./.test(path) ? "outing" : /^\/clubs\/[^/]/.test(path) ? "club" : "other";
}

function read(saved: string | null): Record<string, unknown> {
  try {
    const got = JSON.parse(saved ?? "") as unknown;
    return got && typeof got === "object" ? (got as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
const list = (v: unknown) => (Array.isArray(v) ? v : []);

/** What to remember after counting a step, or null when this browser already counted it today. */
export function countOnce(saved: string | null, today: string, step: Step, via: Via): string | null {
  const was = read(saved);
  const seen = was.day === today ? list(was.seen) : [];
  const one = `${step}/${via}`;
  return seen.includes(one) ? null : JSON.stringify({ day: today, seen: [...seen, one] });
}

/** Coming back, counted once each: which of the two are due, and what to remember. */
export function comingBack(saved: string | null, today: string): { due: ("back_7" | "back_30")[]; keep: string } | null {
  const was = read(saved);
  const days = (Date.parse(today) - Date.parse(String(was.day))) / 86_400_000;
  const due = ([7, 30] as const).filter((n) => days >= n && !list(was.back).includes(n));
  if (!due.length) return null;
  return { due: due.map((n) => `back_${n}` as const), keep: JSON.stringify({ day: was.day, back: [...list(was.back), ...due] }) };
}
