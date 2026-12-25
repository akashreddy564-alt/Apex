/**
 * Ranks the hikes someone has done with as few "which was better?" questions as
 * possible: each new hike is placed by halving the list, as in the app. Past
 * `TOP` hikes, one that loses to the last place is set aside without asking
 * where it goes, so ticking all 16 doesn't mean 50 questions.
 * Pure: every answer returns a new state, so Undo is the state before.
 */
export const TOP = 5;

export interface Duel {
  /** Best first. */
  ranked: string[];
  /** Hiked, below everything in `ranked`. */
  rest: string[];
  /** Still to place; the first one is being placed now. */
  queue: string[];
  low: number;
  high: number;
  asked: number;
}

export type Answer = "new" | "old" | "same";

function next(state: Duel): Duel {
  // The first hike has nothing to compare with.
  if (state.ranked.length === 0 && state.queue.length > 0) {
    return next({ ...state, ranked: [state.queue[0]!], queue: state.queue.slice(1) });
  }
  return { ...state, low: 0, high: state.ranked.length };
}

export function startDuel(hikes: readonly string[]): Duel {
  return next({ ranked: [], rest: [], queue: [...hikes], low: 0, high: 0, asked: 0 });
}

/** Once the top is full, the first question is always against last place. */
function probe(d: Duel): number {
  const fresh = d.low === 0 && d.high === d.ranked.length;
  return fresh && d.ranked.length >= TOP ? d.ranked.length - 1 : (d.low + d.high) >> 1;
}

/** The two hikes to show, or null when the list is finished. */
export function pair(d: Duel): { challenger: string; opponent: string } | null {
  const challenger = d.queue[0];
  if (!challenger) return null;
  return { challenger, opponent: d.ranked[probe(d)]! };
}

export function answer(d: Duel, a: Answer): Duel {
  const challenger = d.queue[0];
  if (!challenger) return d;
  const at = probe(d);
  const queue = d.queue.slice(1);
  const asked = d.asked + 1;
  const place = (index: number): Duel => {
    const all = [...d.ranked.slice(0, index), challenger, ...d.ranked.slice(index)];
    return next({ ranked: all.slice(0, TOP), rest: [...d.rest, ...all.slice(TOP)], queue, low: 0, high: 0, asked });
  };
  // Too close to call: right behind the one it tied with.
  if (a === "same") return place(at + 1);
  const low = a === "old" ? at + 1 : d.low;
  const high = a === "new" ? at : d.high;
  return low >= high ? place(low) : { ...d, low, high, asked };
}

/** Roughly how far through, 0 to 1, for the bar. */
export function progress(d: Duel): number {
  const placed = d.ranked.length + d.rest.length;
  const total = placed + d.queue.length;
  if (d.queue.length === 0) return 1;
  const size = Math.max(1, d.ranked.length);
  const within = 1 - (d.high - d.low) / (size + 1);
  return Math.max(0, (placed - 1 + Math.max(0, within)) / Math.max(1, total - 1));
}

const SLUG = /^[a-z]+$/;

/** The list as a link part: "blood.raven~stone". */
export function encodeList(ranked: readonly string[], rest: readonly string[]): string {
  return ranked.join(".") + (rest.length > 0 ? `~${rest.join(".")}` : "");
}

/** Only hikes on the board, each once. Null for anything shorter than two. */
export function decodeList(raw: string, known: { has(slug: string): boolean }): { ranked: string[]; rest: string[] } | null {
  const seen = new Set<string>();
  const read = (part: string | undefined) =>
    (part ?? "").split(".").filter((slug) => {
      if (!SLUG.test(slug) || !known.has(slug) || seen.has(slug)) return false;
      seen.add(slug);
      return true;
    });
  const [top, others] = raw.split("~");
  const ranked = read(top);
  const rest = read(others);
  return ranked.length >= 2 ? { ranked, rest } : null;
}
