import type { Share } from "./clubs";

/** How someone counts in a club, as three plain choices instead of six switches. */
export interface ShareChoice {
  how: "named" | "quiet" | "off";
  past: boolean;
  imports: boolean;
  delay: number;
}

export function toShare(c: ShareChoice) {
  const on = c.how !== "off";
  return { hikes: on, named: c.how === "named", trails: c.how === "named", imports: on && c.imports, since: c.past ? "all" : "now", delay_hours: c.delay };
}

export function fromShare(s: Share | null | undefined): ShareChoice {
  return { how: !s?.hikes ? "off" : s.named ? "named" : "quiet", past: !!s?.hikes && s.since === null, imports: s?.imports ?? false, delay: s?.delay_hours ?? 24 };
}

export function slugFrom(name: string): string {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f'’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
    .replace(/-$/, "");
}
