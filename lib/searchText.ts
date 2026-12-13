/**
 * Turns what a hiker typed into a search request. Pure, no network: the caller
 * tries `typed` as a place or trail name first and falls back to `request`, so
 * "Twin Falls" or "Hard Labor Creek" still work as names.
 */
import { cutText } from './cutText.ts';
import { US_STATES } from './placeLabel.ts';

export type Feature = 'summit' | 'waterfall' | 'lake';
export type Filters = { feature?: Feature; effort?: 'easier' | 'harder'; shape?: 'loop' | 'out-and-back' };
export type Unsupported = 'dogs' | 'kids' | 'shade' | 'parking';

export interface SearchRequest {
  /** Lower case place words; null when the hiker's location (or only a state) is meant. */
  place: string | null;
  nearMe: boolean;
  radiusM: number | null;
  /**
   * The area was stated: a connecting word ("near Denver"), "near me" or a
   * distance. Without one ("Lake Trail", "Twin Lakes") the words may be a name.
   */
  explicit: boolean;
  filters: Filters;
}

/** What follows the connecting word, read as a place name: "hikes near Mammoth Lakes" isn't about lakes. */
export interface StatedPlace {
  /** "mammoth lakes", without the state. */
  place: string;
  /** With the state words kept: "mount washington". */
  full: string;
  /** The filters typed before the connecting word. */
  filters: Filters;
}

export interface ParsedSearch {
  /** The trimmed text as typed, for matching trail names. */
  name: string;
  /** Lower case, without leading or trailing filler, and without the state (kept when the state is the whole search). */
  typed: string;
  /** Like `typed`, with the words we can't filter on kept: "dog mountain". For matching a trail name in a state. */
  bare: string;
  /** "CO" */
  state: string | null;
  /** The search is just a state. */
  wholeState: boolean;
  /**
   * Like `typed`, but with any state words kept ("mount washington", "boulder colorado", "boulder co").
   * The caller tries `full` as an exact place or trail name first, then `typed` with `state`.
   * Equal to `typed` when no state was read.
   */
  full: string;
  /** Null when there are no request words. With a state and no place, the state is the area. */
  request: SearchRequest | null;
  /** Set with a request whose connecting word is followed by a possible place name. Try it before `request.place`. */
  stated?: StatedPlace;
  unsupported: Unsupported[];
}

const NAME_MAX = 60;
const MAX_RADIUS_M = 96_561; // 60 miles
const METRES_PER_MILE = 1609.344;

type Kind = 'word' | 'filler' | 'comma' | 'state' | 'here' | 'distance' | 'feature' | 'effort' | 'shape' | 'unsupported';

/** One word, or a phrase such as "near me", read from the text. */
interface Item {
  kind: Kind;
  text: string;
  /** The word as typed, before lower-casing: "IN" is Indiana, "in" is not. */
  raw?: string;
  feature?: Feature;
  /** A singular feature word ("falls", "lake") is a name until the text around it says otherwise. */
  weak?: boolean;
  effort?: 'easier' | 'harder';
  shape?: 'loop' | 'out-and-back';
  metres?: number;
  unsupported?: Unsupported;
}

const FILLER = new Set(['trail', 'trails', 'hike', 'hikes', 'hiking', 'best', 'good', 'popular', 'top', 'in', 'near', 'around', 'within']);
const CONNECTORS = new Set(['in', 'near', 'around', 'within']);

/** Phrases and words that mean something; the longest phrase is tried first. */
const PHRASES: Record<string, Omit<Item, 'text'>> = {
  'near me': { kind: 'here' },
  'around me': { kind: 'here' },
  nearby: { kind: 'here' },
  'close by': { kind: 'here' },

  waterfalls: { kind: 'feature', feature: 'waterfall' },
  waterfall: { kind: 'feature', feature: 'waterfall', weak: true },
  falls: { kind: 'feature', feature: 'waterfall', weak: true },
  peaks: { kind: 'feature', feature: 'summit' },
  peak: { kind: 'feature', feature: 'summit', weak: true },
  summits: { kind: 'feature', feature: 'summit' },
  summit: { kind: 'feature', feature: 'summit', weak: true },
  'mountain top': { kind: 'feature', feature: 'summit', weak: true },
  lakes: { kind: 'feature', feature: 'lake' },
  lake: { kind: 'feature', feature: 'lake', weak: true },

  easy: { kind: 'effort', effort: 'easier' },
  easier: { kind: 'effort', effort: 'easier' },
  beginner: { kind: 'effort', effort: 'easier' },
  short: { kind: 'effort', effort: 'easier' },
  hard: { kind: 'effort', effort: 'harder' },
  harder: { kind: 'effort', effort: 'harder' },
  challenging: { kind: 'effort', effort: 'harder' },
  steep: { kind: 'effort', effort: 'harder' },

  loop: { kind: 'shape', shape: 'loop' },
  'out and back': { kind: 'shape', shape: 'out-and-back' },

  'dog friendly': { kind: 'unsupported', unsupported: 'dogs' },
  dogs: { kind: 'unsupported', unsupported: 'dogs' },
  dog: { kind: 'unsupported', unsupported: 'dogs' },
  'kid friendly': { kind: 'unsupported', unsupported: 'kids' },
  kids: { kind: 'unsupported', unsupported: 'kids' },
  kid: { kind: 'unsupported', unsupported: 'kids' },
  'stroller friendly': { kind: 'unsupported', unsupported: 'kids' },
  strollers: { kind: 'unsupported', unsupported: 'kids' },
  stroller: { kind: 'unsupported', unsupported: 'kids' },
  shade: { kind: 'unsupported', unsupported: 'shade' },
  shady: { kind: 'unsupported', unsupported: 'shade' },
  shaded: { kind: 'unsupported', unsupported: 'shade' },
  parking: { kind: 'unsupported', unsupported: 'parking' },
};

const STATE_CODES = new Set(Object.values(US_STATES));
/** Two-letter codes that are also English words: a state only after a comma, or in capitals after a name, after in or near, or alone. */
const CODE_WORDS = new Set(['in', 'or', 'me', 'hi', 'ok', 'oh']);
/** "LA" is Los Angeles, except after one of these (its 40 or so largest and best-known towns) or a comma. */
const LOUISIANA_TOWNS = new RegExp(`(^| )(${[
  'abbeville', 'alexandria', 'bastrop', 'baton rouge', 'bogalusa', 'bossier city', 'breaux bridge', 'chalmette', 'covington', 'crowley',
  'denham springs', 'deridder', 'eunice', 'gonzales', 'grand isle', 'gretna', 'hammond', 'harvey', 'houma', 'jennings', 'kenner', 'lafayette',
  'lake charles', 'laplace', 'leesville', 'madisonville', 'mandeville', 'marrero', 'metairie', 'minden', 'monroe', 'morgan city', 'natchitoches',
  'new iberia', 'new orleans', 'opelousas', 'pineville', 'ponchatoula', 'ruston', 'shreveport', 'slidell', 'st\\.? francisville', 'sulphur',
  'thibodaux', 'west monroe', 'winnfield', 'zachary',
].join('|')})$`);

const DISTANCE_UNITS: Record<string, number> = { mile: METRES_PER_MILE, miles: METRES_PER_MILE, mi: METRES_PER_MILE, km: 1000 };

/** Straight apostrophes, commas as their own word, split on spaces; case kept. */
function toWords(text: string): string[] {
  return text
    .replace(/[‘’ʼ]/g, "'")
    .replace(/-friendly/g, ' friendly')
    .replace(/,/g, ' , ')
    .split(/\s+/)
    .filter(Boolean);
}

/** "within 20 miles of": the radius in metres and how many words it used. */
function readDistance(words: string[], i: number): { metres: number; used: number } | null {
  if (words[i] !== 'within' || !/^\d+(\.\d+)?$/.test(words[i + 1] ?? '')) return null;
  const perUnit = DISTANCE_UNITS[words[i + 2] ?? ''];
  if (!perUnit) return null;
  const metres = Math.min(Math.round(Number(words[i + 1]) * perUnit), MAX_RADIUS_M);
  return { metres, used: words[i + 3] === 'of' ? 4 : 3 };
}

/** The words, with the meaningful phrases picked out. */
function readItems(rawWords: string[]): Item[] {
  const words = rawWords.map((word) => word.toLowerCase());
  // "trails near ME" is Maine. With everything in capitals, it's near me.
  const allCapitals = !rawWords.some((word) => /[a-z]/.test(word));
  const items: Item[] = [];
  let i = 0;
  while (i < words.length) {
    const distance = readDistance(words, i);
    if (distance) {
      items.push({ kind: 'distance', text: words.slice(i, i + distance.used).join(' '), metres: distance.metres });
      i += distance.used;
      continue;
    }
    let item: Item | null = null;
    for (const length of [3, 2, 1]) {
      const text = words.slice(i, i + length).join(' ');
      const phrase = words.length - i >= length ? PHRASES[text] : undefined;
      const maine = phrase?.kind === 'here' && rawWords[i + length - 1] === 'ME' && !allCapitals;
      if (phrase && !maine) {
        item = { ...phrase, text };
        i += length;
        break;
      }
    }
    if (!item) {
      const text = words[i++];
      item = { kind: text === ',' ? 'comma' : FILLER.has(text) ? 'filler' : 'word', text, raw: rawWords[i - 1] };
    }
    items.push(item);
  }
  return items;
}

const isWordLike = (item: Item) => item.kind === 'word' || (item.kind === 'feature' && item.weak === true);

/** Marks a state at the end ("boulder colorado", "boulder, co"); returns its code. */
function takeState(items: Item[]): string | null {
  readInAsIndiana(items);
  let end = items.length - 1;
  while (end >= 0 && ['filler', 'unsupported', 'comma'].includes(items[end].kind)) end--;
  if (end < 0 || !isWordLike(items[end])) return null;

  let start = end;
  while (start > 0 && end - start < 2 && isWordLike(items[start - 1])) start--;
  for (let first = start; first <= end; first++) {
    const text = items.slice(first, end + 1).map((it) => it.text).join(' ');
    const code = US_STATES[text] ?? codeAfterWord(items, first, end, text);
    if (code) {
      for (let i = first; i <= end; i++) items[i].kind = 'state';
      return code;
    }
  }
  return null;
}

/** A last "in" is filler, except after a comma ("Gary, in") or in capitals after a word ("Gary IN"), after in or near, or alone. */
function readInAsIndiana(items: Item[]) {
  const last = items[items.length - 1];
  const before = items[items.length - 2];
  if (last?.kind !== 'filler' || last.text !== 'in') return;
  if (before?.kind === 'comma' || (last.raw === 'IN' && (!before || isWordLike(before) || isInOrNear(before)))) last.kind = 'word';
}

const isInOrNear = (item: Item) => item.kind === 'filler' && CONNECTORS.has(item.text);

/**
 * "co" counts after a comma, or as the last word after a name ("boulder co").
 * In capitals it also counts alone, after in or near, and after words that
 * aren't a name ("easy hikes MT"); a code that is a word, only alone or after in or near.
 */
function codeAfterWord(items: Item[], first: number, end: number, text: string): string | null {
  const code = text.toUpperCase();
  if (first !== end || !STATE_CODES.has(code)) return null;
  const before = items[first - 1];
  if (before?.kind === 'comma') return code;
  const capitals = items[first].raw === code;
  const isWord = CODE_WORDS.has(text);
  if (before && isWordLike(before)) {
    if (capitals && code === 'LA') return LOUISIANA_TOWNS.test(items.slice(0, first).map((it) => it.text).join(' ')) ? 'LA' : 'CA';
    return capitals || !isWord ? code : null;
  }
  if (!capitals || code === 'LA') return null;
  if (isWord) return items.length === 1 || (before && isInOrNear(before)) ? code : null;
  return before?.kind === 'here' ? null : code;
}

/** "LA" on its own ("hikes near LA") is Los Angeles; in "LA Jolla" it is part of a name. */
function spellLosAngeles(items: Item[]) {
  items.forEach((item, i) => {
    const beside = [items[i - 1], items[i + 1]].some((it) => it && isWordLike(it));
    if (item.kind === 'word' && item.raw === 'LA' && !beside) item.text = 'los angeles';
  });
}

/** "waterfall hikes", "lake trails": as good as a plural. After a name ("Standley Lake Trails") only "waterfall" is, which is rarely part of one. */
function readsAsPlural(items: Item[], i: number): boolean {
  if (!['hikes', 'trails'].includes(items[i + 1]?.text ?? '')) return false;
  const before = items[i - 1];
  return items[i]!.text === 'waterfall' || !before || !isWordLike(before);
}

/**
 * Singular feature words become request words only before near, in, around, within or near me
 * ("waterfall hikes near" too), when they read as a plural, or when nothing else is left.
 */
function settleSingularFeatures(items: Item[]) {
  const hasPlainWords = items.some((item) => item.kind === 'word');
  items.forEach((item, i) => {
    if (item.kind !== 'feature' || !item.weak) return;
    const next = items.slice(i + 1).find((it) => it.kind !== 'filler' || CONNECTORS.has(it.text));
    const followed = !!next && (next.kind === 'here' || isConnector(next));
    if (!followed && !readsAsPlural(items, i) && hasPlainWords) item.kind = 'word';
  });
}

function firstOf<K extends keyof Item>(items: Item[], kind: Kind, key: K): Item[K] | undefined {
  return items.find((item) => item.kind === kind)?.[key];
}

function readFilters(items: Item[]): Filters {
  const filters: Filters = {};
  const feature = firstOf(items, 'feature', 'feature');
  const effort = firstOf(items, 'effort', 'effort');
  const shape = firstOf(items, 'shape', 'shape');
  if (feature) filters.feature = feature;
  if (effort) filters.effort = effort;
  if (shape) filters.shape = shape;
  return filters;
}

const isConnector = (item: Item) => item.kind === 'distance' || (item.kind === 'filler' && CONNECTORS.has(item.text));

function buildRequest(items: Item[], state: string | null): SearchRequest | null {
  const filters = readFilters(items);
  const here = items.some((item) => item.kind === 'here');
  const radiusM = firstOf(items, 'distance', 'metres') ?? null;
  if (Object.keys(filters).length === 0 && !here && radiusM === null) return null;

  const words = items.filter((item) => item.kind === 'word').map((item) => item.text);
  const place = here || words.length === 0 ? null : words.join(' ');
  const explicit = here || items.some(isConnector);
  return { place, nearMe: here || (place === null && state === null), radiusM, explicit, filters };
}

/** What is left to try as a name: no unsupported phrases unless asked, no commas, no filler at either end. */
function buildTyped(items: Item[], keepState: boolean, keepUnsupported = false): string {
  const kept = items.filter(
    (item) => item.kind !== 'comma' && (keepUnsupported || item.kind !== 'unsupported') && (keepState || item.kind !== 'state'),
  );
  const edge = (item: Item) => item.kind === 'filler' || item.kind === 'here';
  let start = 0;
  let end = kept.length;
  while (start < end && edge(kept[start])) start++;
  while (end > start && edge(kept[end - 1])) end--;
  return kept.slice(start, end).map((item) => item.text).join(' ');
}

/** The place after the last connecting word that has one. Request words alone ("near lakes") need a state to be a place. */
function buildStated(items: Item[]): StatedPlace | undefined {
  if (items.some((item) => item.kind === 'here')) return undefined;
  for (let i = items.length - 1; i >= 0; i--) {
    if (!isConnector(items[i])) continue;
    const after = items.slice(i + 1).filter((item) => item.kind !== 'distance');
    const place = buildTyped(after, false);
    if (place && after.some((item) => item.kind === 'word' || item.kind === 'state')) {
      return { place, full: buildTyped(after, true), filters: readFilters(items.slice(0, i)) };
    }
  }
  return undefined;
}

function buildName(text: string): string {
  return cutText(text.replace(/\s+/g, ' ').trim(), NAME_MAX).trim();
}

export function parseSearch(text: string): ParsedSearch {
  const items = readItems(toWords(text));
  const unsupported = [...new Set(items.flatMap((item) => (item.unsupported ? [item.unsupported] : [])))];
  const state = takeState(items);
  spellLosAngeles(items);
  settleSingularFeatures(items);

  const request = buildRequest(items, state);
  const stated = request ? buildStated(items) : undefined;
  const wholeState = state !== null && request === null && !items.some((item) => item.kind === 'word');
  return {
    name: buildName(text),
    typed: buildTyped(items, wholeState),
    bare: buildTyped(items, wholeState, true),
    full: buildTyped(items, true),
    state,
    wholeState,
    request,
    ...(stated && { stated }),
    unsupported,
  };
}
