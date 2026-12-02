/**
 * Summit's landmark catalog: the shape of data/landmarks.json (built by
 * scripts/summit/build.mjs), today's answer, and the guess search. Pure.
 */

import { dayNumber, placeFor, type LandmarkKind, type SummitPlace } from './summit.ts';

export interface Landmark {
  id: string;
  name: string;
  aliases: string[];
  kind: LandmarkKind;
  country: string;
  region: string | null;
  lat: number;
  lon: number;
  elevationM: number | null;
  /** An intro sentence with the name blanked. */
  clue: string | null;
  source: string;
  /** A year of English Wikipedia views: the "is it famous" floor. */
  views: number;
  photo: { url: string; page: string; author: string; licence: string };
}

/**
 * The fixed order of days, written by the catalog build. Day 0 is `start`.
 * `passes` run back to back; each one shows every landmark once. The build
 * only ever appends or rewrites days after the frozen window (today plus
 * FREEZE_DAYS), so shipping a new list never changes a day someone has seen.
 */
export interface Schedule {
  start: string;
  passes: string[][];
}

export interface Catalog {
  built: string;
  landmarks: Landmark[];
  schedule?: Schedule;
}

/** Days from today that a rebuild may not change. */
export const FREEZE_DAYS = 14;

/**
 * The first day of the landmark schedule. Days before it keep the original
 * 20-mountain rotation, so nobody's past games or streak change.
 */
export const CUTOVER = '2026-12-03';

export function toPlace(landmark: Landmark): SummitPlace {
  return {
    id: landmark.id,
    name: landmark.name,
    elevationM: landmark.elevationM,
    region: landmark.region ?? '',
    country: landmark.country,
    kind: landmark.kind,
    aliases: landmark.aliases,
    coords: [landmark.lat, landmark.lon],
  };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Can `counts` (kind -> how many left) still be laid out with no two of a
 * kind side by side, when the day before is `prev`? Yes when no kind has
 * more than half (rounded up), and `prev`'s kind isn't the one that would
 * have to go first.
 */
function canArrange(counts: ReadonlyMap<LandmarkKind, number>, prev: LandmarkKind | null): boolean {
  let n = 0;
  let most = 0;
  for (const count of counts.values()) {
    n += count;
    most = Math.max(most, count);
  }
  if (most > Math.ceil(n / 2)) return false;
  if (prev && n % 2 === 1 && (counts.get(prev) ?? 0) === (n + 1) / 2) return false;
  return true;
}

/**
 * One pass through the catalog: every landmark once, in a shuffled order
 * seeded by the pass number, with the same kind never two days running.
 * Each day takes the first landmark in the shuffle whose kind differs from
 * yesterday's and still leaves the rest arrangeable, so it never gets stuck.
 * `before` is the kind of the day before the pass starts.
 */
export function passOrder(items: readonly { id: string; kind: LandmarkKind }[], pass: number, before: LandmarkKind | null = null): string[] {
  const pool = [...items].sort((a, b) => a.id.localeCompare(b.id));
  const random = mulberry32(pass * 104_729 + 31);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  const counts = new Map<LandmarkKind, number>();
  for (const item of pool) counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
  const out: string[] = [];
  let prev = before;
  while (pool.length) {
    let index = pool.findIndex((item) => {
      if (item.kind === prev) return false;
      counts.set(item.kind, counts.get(item.kind)! - 1);
      const ok = canArrange(counts, item.kind);
      counts.set(item.kind, counts.get(item.kind)! + 1);
      return ok;
    });
    // Only when one kind outnumbers everything else combined; never with this catalog.
    if (index < 0) index = pool.findIndex((item) => item.kind !== prev);
    if (index < 0) index = 0;
    const [item] = pool.splice(index, 1);
    counts.set(item!.kind, counts.get(item!.kind)! - 1);
    out.push(item!.id);
    prev = item!.kind;
  }
  return out;
}

const passCache = new Map<string, string[]>();

/** Pass `pass`, chained to the end of the pass before it so the seam has no repeat either. */
function chainedPass(catalog: readonly Landmark[], pass: number): string[] {
  const key = `${catalog.length}:${pass}`;
  const hit = passCache.get(key);
  if (hit) return hit;
  let before: LandmarkKind | null = null;
  if (pass > 0) {
    const last = chainedPass(catalog, pass - 1).at(-1)!;
    before = catalog.find((l) => l.id === last)?.kind ?? null;
  }
  const order = passOrder(catalog, pass, before);
  passCache.set(key, order);
  return order;
}

const flatCache = new WeakMap<Schedule, string[]>();

function flat(schedule: Schedule): string[] {
  let out = flatCache.get(schedule);
  if (!out) {
    out = schedule.passes.flat();
    flatCache.set(schedule, out);
  }
  return out;
}

/**
 * Today's landmark id. Before the cutover, the original rotation; then the
 * fixed schedule; past its end (years out), passes generated the same way.
 */
export function answerIdFor(day: string, catalog: readonly Landmark[], legacy: readonly SummitPlace[], schedule?: Schedule): string {
  if (day < CUTOVER) return placeFor(day, legacy).id;
  if (schedule) {
    const index = dayNumber(day) - dayNumber(schedule.start);
    const id = flat(schedule)[index];
    if (index >= 0 && id && catalog.some((l) => l.id === id)) return id;
  }
  const n = catalog.length;
  const index = dayNumber(day) - dayNumber(CUTOVER);
  const pass = Math.floor(index / n);
  return chainedPass(catalog, pass)[index - pass * n]!;
}

/** Lowercase, no accents or punctuation, "mt" and "st" spelled out. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\bmt\b/g, 'mount')
    .replace(/\bst\b/g, 'saint')
    .trim();
}

/**
 * Places for a typed guess: names and aliases that start with it first,
 * then ones containing it, then a country match. Already-guessed places are
 * left out.
 */
export function searchPlaces(query: string, places: readonly SummitPlace[], skip: readonly string[], limit = 6): SummitPlace[] {
  const q = fold(query);
  if (!q) return [];
  const scored: { place: SummitPlace; score: number }[] = [];
  for (const place of places) {
    if (skip.includes(place.id)) continue;
    const names = [place.name, ...(place.aliases ?? [])].map(fold);
    let score = 0;
    if (names.some((n) => n === q)) score = 4;
    else if (names.some((n) => n.startsWith(q) || n.split(' ').some((w) => w.startsWith(q)))) score = 3;
    else if (names.some((n) => n.includes(q))) score = 2;
    else if (fold(place.country).startsWith(q)) score = 1;
    if (score) scored.push({ place, score });
  }
  scored.sort((a, b) => b.score - a.score || a.place.name.localeCompare(b.place.name));
  return scored.slice(0, limit).map((s) => s.place);
}

const namesOf = (place: SummitPlace) => [place.name, ...(place.aliases ?? [])].map(fold);

/**
 * Every place you can guess. The catalog first; then the original peaks and
 * decoys, but only ones whose names the catalog doesn't already use, so a
 * name never appears twice in the list (two "Eiger"s would let a right answer
 * score as a miss). `all` keeps every id, so a past day still finds its answer.
 */
export function mergePlaces(catalog: readonly SummitPlace[], extra: readonly SummitPlace[]): { searchable: SummitPlace[]; all: Map<string, SummitPlace> } {
  const all = new Map<string, SummitPlace>();
  const taken = new Set<string>();
  const searchable: SummitPlace[] = [];
  for (const place of catalog) {
    all.set(place.id, place);
    searchable.push(place);
    for (const name of namesOf(place)) taken.add(name);
  }
  for (const place of extra) {
    if (all.has(place.id)) continue;
    all.set(place.id, place);
    if (namesOf(place).some((name) => taken.has(name))) continue;
    searchable.push(place);
    for (const name of namesOf(place)) taken.add(name);
  }
  searchable.sort((a, b) => a.name.localeCompare(b.name));
  return { searchable, all };
}

/**
 * The list for one day. If the day's answer was left out as a twin (an old
 * day whose answer is the original "Eiger"), it goes back in and its twin
 * comes out, so the right name is always the one that scores.
 */
export function placesForDay(searchable: readonly SummitPlace[], all: ReadonlyMap<string, SummitPlace>, answerId: string): readonly SummitPlace[] {
  if (searchable.some((p) => p.id === answerId)) return searchable;
  const answer = all.get(answerId);
  if (!answer) return searchable;
  const names = new Set(namesOf(answer));
  return [...searchable.filter((p) => !namesOf(p).some((n) => names.has(n))), answer].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The schedule for a rebuilt catalog. Everything up to `todayIndex +
 * FREEZE_DAYS` is kept exactly; the rest of that pass is refilled with the
 * landmarks it hasn't shown yet (new ones included), and whole passes are
 * added until it reaches `minDays` past today. Throws if a kept day names a
 * landmark that is no longer in the catalog: put it back, or wait for its day
 * to pass.
 */
export function extendSchedule(catalog: readonly Landmark[], old: Schedule | undefined, todayIndex: number, minDays: number): Schedule {
  const kindById = new Map(catalog.map((l) => [l.id, l.kind]));
  const keepDays = Math.max(0, todayIndex + 1 + FREEZE_DAYS);
  const passes: string[][] = [];
  let used = 0;
  for (const pass of old?.passes ?? []) {
    if (used >= keepDays) break;
    const kept = pass.slice(0, keepDays - used);
    const missing = kept.filter((id) => !kindById.has(id));
    if (missing.length) throw new Error(`still scheduled within the frozen days, so they can't be removed yet: ${missing.join(', ')}`);
    passes.push(kept);
    used += kept.length;
  }
  const lastKind = (): LandmarkKind | null => {
    const id = passes.at(-1)?.at(-1);
    return id ? (kindById.get(id) ?? null) : null;
  };
  // Refill the pass in progress with what it hasn't shown yet.
  if (passes.length) {
    const current = passes[passes.length - 1]!;
    const shown = new Set(current);
    const rest = catalog.filter((l) => !shown.has(l.id));
    current.push(...passOrder(rest, passes.length - 1, lastKind()));
  }
  while (passes.flat().length < todayIndex + 1 + minDays) {
    passes.push(passOrder(catalog, passes.length, lastKind()));
  }
  return { start: old?.start ?? CUTOVER, passes };
}
