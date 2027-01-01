/** A search as it sits in the address, so it can be shared and gone back to. Where someone is never goes in it. */
import type { Ground, Pace, Wants } from "./club";

export const MODES = { best: "Best match", new: "Not in my log", again: "Worth repeating", rested: "Least recently led", name: "A to Z" } as const;
export type Mode = keyof typeof MODES;
type Asked = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const list = (v: string | string[] | undefined) => one(v).split(",").filter(Boolean);
const metres = (v: string | string[] | undefined) => {
  const n = Number(one(v));
  return one(v) && Number.isFinite(n) && n >= 0 && n < 1e6 ? n : undefined;
};
const PACE_IDS = ["social", "steady", "vigorous"];
const GROUND_IDS = ["paved", "smooth", "rocky", "roots", "steep", "crossings", "scramble", "exposed"];

export const modeOf = (asked: Asked): Mode => (Object.hasOwn(MODES, one(asked.sort)) ? (one(asked.sort) as Mode) : "best");
export const textOf = (asked: Asked) => one(asked.q).slice(0, 60);

/** Takes only what a search can hold; anything else in the address is ignored. */
export function wantsOf(asked: Asked): Wants {
  return tidy({
    levels: list(asked.effort).filter((l) => /^[0-4]$/.test(l)),
    min_m: metres(asked.min),
    max_m: metres(asked.max),
    max_gain_m: metres(asked.climb),
    paces: list(asked.pace).filter((p) => PACE_IDS.includes(p)) as Pace[],
    avoid: list(asked.avoid).filter((g) => GROUND_IDS.includes(g)) as Ground[],
  });
}

/** Drops what wasn't asked for, so an empty list and no list are the same search. */
export function tidy(w: Wants): Wants {
  return Object.fromEntries(Object.entries(w).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0))) as Wants;
}

export const same = (a: Wants, b: Wants) => address(a, "best", "") === address(b, "best", "");

export function address(w: Wants, mode: Mode, text: string): string {
  const p = new URLSearchParams();
  const put = (k: string, v: string | number | undefined) => v !== undefined && v !== "" && p.set(k, String(v));
  put("effort", [...(w.levels ?? [])].map(String).sort().join(","));
  put("min", w.min_m);
  put("max", w.max_m);
  put("climb", w.max_gain_m);
  put("pace", [...(w.paces ?? [])].sort().join(","));
  put("avoid", [...(w.avoid ?? [])].sort().join(","));
  if (mode !== "best") put("sort", mode);
  put("q", text.trim());
  return p.toString().replaceAll("%2C", ",");
}
