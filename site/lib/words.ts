/** Everything the clubs pages say about numbers, in one place. Pure, so it's tested from the root. */
import type { Found, Missing, OutingPage, Outing, Pace, Reason, Route, Told, Wants } from "./club";

type U = "mi" | "km";
const num = (n: number, digits: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(n);
const miles = (m: number, u: U) => num(m / (u === "mi" ? 1609.344 : 1000), 1);
const feet = (m: number, u: U) => `${num(u === "mi" ? m / 0.3048 : m, 0)} ${u === "mi" ? "ft" : "m"}`;

export const PACE_WORDS: Record<Pace, string> = { social: "Social pace", steady: "Steady pace", vigorous: "Vigorous pace" };
export const EFFORT_WORDS = ["Easiest", "Moderate", "Moderately strenuous", "Strenuous", "Very strenuous"] as const;
const SHAPE_WORDS: Record<string, string> = { loop: "loop", "out-and-back": "out and back", "point-to-point": "point to point" };
const TERRAIN_WORDS: Record<string, string> = { paved: "paved", smooth: "smooth", rocky: "rocky", roots: "roots", steep: "steep", crossings: "creek crossings", scramble: "scrambling", exposed: "exposed" };

const AGAIN: Record<string, string> = { yes: "yes", maybe: "maybe", no: "no" };
const FELT: Record<string, string> = { easier: "easier", right: "about right", harder: "harder" };

/** "14 of 19 would do it again. 3 said maybe." Never a percentage, and never more than was published. */
export function tellAgain(t: Told): string | null {
  if (!t) return null;
  if (t.most) return t.most === "yes" ? `Almost everyone who answered (${t.n}) would do it again` : t.most === "maybe" ? `Most of the ${t.n} who answered said maybe` : `Most of the ${t.n} who answered wouldn’t do it again`;
  if (t.mixed || !t.counts) return `Mixed answers from ${t.n} people`;
  const { yes, ...rest } = t.counts;
  const others = Object.entries(rest).map(([k, n]) => `${n} said ${AGAIN[k]}`);
  if (t.others) others.push(`${t.others} said something else`);
  return yes ? [`${yes} of ${t.n} would do it again`, ...others].join(", ") : `${others.join(", ")}, of ${t.n}`;
}

export function tellFelt(t: Told): string | null {
  if (!t) return null;
  if (t.most) return `Almost everyone who answered (${t.n}) found it ${t.most === "right" ? "about as described" : `${t.most} than described`}`;
  if (t.mixed || !t.counts) return `Mixed answers from ${t.n} people on how it compared with the description`;
  const order = ["right", "easier", "harder"].filter((k) => t.counts![k]);
  return `Compared with the description: ${order.map((k) => `${t.counts![k]} ${FELT[k]}`).join(", ")}${t.others ? `, ${t.others} something else` : ""}, of ${t.n}`;
}

/** Asks a leader to look again when half or more disagreed with the description the same way. Only from what members can see too; nothing changes by itself. */
export function offDescription(t: Told): string | null {
  const way = !t ? null : t.most ? (t.most === "right" ? null : t.most) : (["harder", "easier"].find((k) => (t.counts?.[k] ?? 0) * 2 >= t.n) ?? null);
  return way ? `Many found this ${way} than described. Look over the route’s distance, climb, pace and warnings. Nothing changes unless you change it.` : null;
}

export function rangeWords(min: number | undefined, max: number | undefined, u: U): string | null {
  if (min != null && max != null) return `${miles(min, u)}–${miles(max, u)} ${u}`;
  if (min != null) return `${miles(min, u)} ${u} or more`;
  return max != null ? `Up to ${miles(max, u)} ${u}` : null;
}

/** What a search asks for, as one line. */
export function wantsLine(w: Wants, u: U, near?: { km: number } | null): string {
  const parts = [
    rangeWords(w.min_m, w.max_m, u),
    ...(w.paces ?? []).map((p) => PACE_WORDS[p]),
    ...(w.levels ?? []).map((l) => (l === "none" ? "Not rated" : EFFORT_WORDS[Number(l)])),
    w.max_gain_m != null ? `Up to ${feet(w.max_gain_m, u)} of climb` : null,
    ...(w.avoid ?? []).map((a) => `No ${TERRAIN_WORDS[a]}`),
    near ? `Within ${miles(near.km * 1000, u)} ${u}` : null,
  ].filter(Boolean);
  return parts.join(", ") || "Every route";
}

/** Why a route came up: only things that are so. */
export function whyWords(r: Pick<Found, "why" | "lovers" | "led" | "again" | "away_m" | "level" | "pace">, w: Wants, u: U): string[] {
  const say: Record<Reason, () => string | null> = {
    distance: () => `Matches your ${rangeWords(w.min_m, w.max_m, u)} range`,
    level: () => (r.level == null ? null : `${EFFORT_WORDS[r.level]}, as you asked`),
    pace: () => (r.pace ? `${PACE_WORDS[r.pace]}, as you asked` : null),
    climb: () => (w.max_gain_m == null ? null : `Under ${feet(w.max_gain_m, u)} of climb`),
    place: () => (r.away_m == null ? null : `${miles(r.away_m, u)} ${u} away in a straight line`),
    saved: () => "You saved it",
    new: () => "Not in your Apex log",
    again: () => tellAgain(r.again),
    mine: () => "You said you’d do it again",
    loved: () => (r.lovers ? `${r.lovers} people you follow rank this trail high` : null),
  };
  return r.why.map((k) => say[k]?.()).filter((x): x is string => !!x);
}

const LACKS: Record<Missing, string> = { level: "how hard it is", climb: "the climb", pace: "the pace", terrain: "the terrain", place: "where it starts" };
/** For "Needs confirmation": what nobody has filled in. */
export function missingWords(missing: Missing[]): string {
  const all = missing.map((m) => LACKS[m]);
  const last = all.pop();
  return `Nobody has added ${all.length ? `${all.join(", ")} or ${last}` : last} yet`;
}

/** "4.5 mi · 500 ft of climb · loop" */
export function factsLine(r: Pick<Route, "distance_m" | "gain_m" | "shape">, u: U): string {
  return [`${miles(r.distance_m, u)} ${u}`, r.gain_m == null ? "climb not known" : `${feet(r.gain_m, u)} of climb`, SHAPE_WORDS[r.shape]].filter(Boolean).join(", ");
}

const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

/** A plain summary a leader can paste into the club's own email. They read it over first. */
export function outingText(o: Outing | OutingPage, u: U, link: string): string {
  return [
    `${o.title}: ${day(o.hike_on)}`,
    `${o.route_name}${o.area ? `, ${o.area}` : ""}`,
    `${factsLine(o, u)}.${o.pace ? ` ${PACE_WORDS[o.pace]}.` : ""}${o.level == null ? "" : ` Estimated effort: ${EFFORT_WORDS[o.level]}.`}`,
    o.terrain.length ? `Terrain: ${o.terrain.map((t) => TERRAIN_WORDS[t]).join(", ")}.` : "",
    o.warnings ? `Heads up: ${o.warnings}` : "",
    o.note,
    o.signup_url ? `\nSign up with the club: ${o.signup_url}` : "",
    `${o.signup_url ? "" : "\n"}Details on Apex (members only): ${link}`,
  ]
    .filter((line, i) => line || i === 0)
    .join("\n");
}

/** Two or three routes side by side, as text. */
export function shortlistText(title: string, note: string, routes: Route[], u: U, link: string): string {
  return [title, note, ...routes.map((r, i) => `\n${i + 1}. ${r.name}${r.area ? `, ${r.area}` : ""}\n${factsLine(r, u)}.${r.pace ? ` ${PACE_WORDS[r.pace]}.` : ""}${r.level == null ? "" : ` Estimated effort: ${EFFORT_WORDS[r.level]}.`}${r.warnings ? `\nHeads up: ${r.warnings}` : ""}`), `\nOn Apex (members only): ${link}`]
    .filter(Boolean)
    .join("\n");
}
