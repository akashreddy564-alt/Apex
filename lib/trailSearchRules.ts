/**
 * The decisions behind a trail search: which place and filters the text means,
 * and which trails go in which section. Pure, no network: `trailSearch.ts`
 * makes the calls.
 */
import { distanceM } from './catalogRoute.ts';
import { spellMount } from './mountWords.ts';
import { choosePlace, isNamed, statePlace, type SearchPlace } from './searchPlaces.ts';
import type { Feature, Filters, ParsedSearch, Range, SearchRequest, Sort, Unsupported } from './searchText.ts';

export interface TrailHit {
  id: string;
  name: string;
  region: string;
  tag: Feature | null;
  wellKnown: boolean;
  point: [number, number] | null; // [lon, lat]
  /** Metres in a straight line: for an area's trails from the place searched, for name matches from the hiker. */
  awayM: number | null;
}

/** How a call to the server or Mapbox went. `missing`: the function isn't on the server yet. `stalled`: no answer in time. */
export type CallState = 'ok' | 'skipped' | 'missing' | 'offline' | 'stalled' | 'failed';

const METRES_PER_MILE = 1609.344;
/** 60 miles: the widest search. */
export const MAX_RADIUS_M = 96_561;
/** 10 miles: a hike for after work. Further is one to drive to. */
export const CLOSE_M = 16_093;
const KNOWN_NEAR_M = 64_374;
const KNOWN_ENOUGH = 6;
const KNOWN_MAX = 10;
const MORE_MAX = 20;
const ALSO_MAX = 3;
const REPEAT_M = 3_219;

const UNSUPPORTED_NOTES: Record<Unsupported, string> = {
  dogs: 'Apex doesn’t know which trails allow dogs yet.',
  kids: 'Apex doesn’t know which trails suit kids yet.',
  shade: 'Apex doesn’t know which trails have shade yet.',
  parking: 'Apex doesn’t have parking details yet.',
  views: 'Apex can’t tell which trails have the best views yet, so these are the best trails there.',
  water: 'Apex can’t filter by beaches, rivers or creeks yet, so these are the best trails there.',
  terrain: 'Apex can’t filter by canyons, forests or caves yet, so these are the best trails there.',
  season: 'Apex doesn’t know about wildflowers, fall colors or snow yet.',
  access: 'Apex doesn’t know which trails are paved or accessible yet.',
  activity: 'Apex doesn’t have camping, biking or other activity details yet.',
  crowds: 'Apex doesn’t know how busy trails are yet.',
};
export const FOREIGN_NOTE = 'Apex covers US trails for now.';

/** Notes about the request itself. Any other note says an area has no trails. */
export const isGeneralNote = (note: string): boolean =>
  note === FOREIGN_NOTE || note === SIZE_LATER_NOTE || Object.values(UNSUPPORTED_NOTES).includes(note) || /estimates\.$|first\.$|moderate\.$/.test(note);

export const unsupportedNotes = (words: Unsupported[]): string[] => words.map((word) => UNSUPPORTED_NOTES[word]);

// --- Rows and names ---------------------------------------------------------

const FEATURES: unknown[] = ['summit', 'waterfall', 'lake'] satisfies Feature[];

function num(value: unknown): number | null {
  if (typeof value === 'string' ? value.trim() === '' : typeof value !== 'number') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Rows of `trails_by_place` or `search_trails`. Rows without an id and a name are skipped. */
export function trailHits(rows: unknown): TrailHit[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row: Record<string, unknown> | null) => {
    const id = row?.id;
    const name = row?.name;
    if (!row || typeof id !== 'string' || !id || typeof name !== 'string' || !name.trim()) return [];
    const lon = num(row.lon);
    const lat = num(row.lat);
    return [
      {
        id,
        name,
        region: typeof row.region === 'string' ? row.region : '',
        tag: FEATURES.includes(row.tag) ? (row.tag as Feature) : null,
        wellKnown: row.well_known === true,
        point: lon === null || lat === null ? null : [lon, lat],
        awayM: num(row.away_m),
      } satisfies TrailHit,
    ];
  });
}

/** Lower case, "mt" as "mount", without accents or punctuation. Empty when nothing Latin is left. */
function nameKey(name: string): string {
  return spellMount(name)
    .normalize('NFD')
    .replace(/[̀-ͯ.'’‘ʻʼ`]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** What names are compared by: "Mist" and "Mist Trail" are the same. */
const trailKey = (name: string) => nameKey(name).replace(/ trail$/, '');

function sameName(name: string, hits: TrailHit[]): TrailHit[] {
  const wanted = trailKey(name);
  return wanted === '' ? [] : hits.filter((hit) => trailKey(hit.name) === wanted);
}

/** Trails whose name holds one of the texts, from the start of a word: "Ames" isn't in "James Peak". */
export function containing(texts: string[], hits: TrailHit[]): TrailHit[] {
  const wanted = texts.map(trailKey).filter(Boolean);
  return hits.filter((hit) => wanted.some((key) => ` ${nameKey(hit.name)}`.includes(` ${key}`)));
}

/** "Colorado Trail": trails whose name starts with the whole text. None unless the text ends in "trail". */
export function startingWith(text: string, hits: TrailHit[]): TrailHit[] {
  const wanted = nameKey(text);
  return / trail$/.test(wanted) ? hits.filter((hit) => `${nameKey(hit.name)} `.startsWith(`${wanted} `)) : [];
}

/** What a trail of the searched name holds, beside a place: all the text when it is the place's own name ("Mount Washington"), else not its state. */
export const nameTexts = ({ full, typed, bare }: ParsedSearch, place: SearchPlace): string[] =>
  isNamed(place, full) ? [full] : [typed, bare];

/** Beside trails of an area, a little-known one over 60 miles away isn't what "Moab" or "lake" meant, whatever its name. */
export const isFarFetched = (best: TrailHit): boolean => !best.wellKnown && best.awayM !== null && best.awayM > MAX_RADIUS_M;

/** The text is the trail's whole name with its "trail": "Moab Trail", not "Moab" or "Moab trails". */
export const saysTrail = (name: string, hit: TrailHit): boolean => / trail$/.test(nameKey(name)) && nameKey(name) === nameKey(hit.name);

/** The first trail with exactly this name. */
export function bestHit(name: string, hits: TrailHit[]): TrailHit | null {
  return sameName(name, hits)[0] ?? null;
}

const byDistance = (a: TrailHit, b: TrailHit) =>
  a.awayM === b.awayM ? 0 : (a.awayM ?? Infinity) - (b.awayM ?? Infinity);

/** Every trail with exactly this name, nearest first; those without a distance keep their order, last. */
export function exactHits(name: string, hits: TrailHit[]): TrailHit[] {
  return sameName(name, hits).sort(byDistance);
}

/** The same hits with their distance from a point; none when either point is unknown. */
export function measured(hits: TrailHit[], from: [number, number] | null): TrailHit[] {
  return hits.map((hit) => ({ ...hit, awayM: from && hit.point ? distanceM(from, hit.point) : null }));
}

/** Hits no further than the radius. One without a distance (a whole state) stays. */
export function withinRadius(hits: TrailHit[], radiusM: number): TrailHit[] {
  return hits.filter((hit) => hit.awayM === null || hit.awayM <= radiusM);
}

/** Hits within a radius of a point, nearest first. One without a point is left out. */
export function nearestHits(hits: TrailHit[], from: [number, number], radiusM: number, max: number): TrailHit[] {
  return withinRadius(measured(hits.filter((hit) => hit.point), from), radiusM).sort(byDistance).slice(0, max);
}

// --- What the text means ----------------------------------------------------

/** "waterfalls near me", "easy waterfalls", or only filler words ("trails"). */
export function meansNearMe(parsed: ParsedSearch): boolean {
  const blank = parsed.name.replace(/[\s,]/g, '') === '';
  return parsed.request?.nearMe === true || (parsed.full === '' && !blank);
}

export interface ResolvedSearch {
  place: SearchPlace | null;
  also: SearchPlace[];
  suggestions: SearchPlace[];
  /** Null when the words were a name after all. */
  request: SearchRequest | null;
  unsupported: Unsupported[];
}

/** One way to read the text as a place, and what is asked of that place. */
interface Reading {
  text: string;
  state: string | null;
  request: SearchRequest | null;
}

/** The readings in the order they are tried. Names come before requests. */
function readings({ full, typed, state, stated }: ParsedSearch, request: SearchRequest | null): Reading[] {
  const list: Reading[] = [{ text: full, state: null, request: null }];
  // Not for "waterfalls in Colorado", where the state is the area.
  const stateIsArea = request?.explicit === true && !stated;
  if (state && !stateIsArea) list.push({ text: typed, state, request: null });
  if (request && stated) {
    const asked = { ...request, place: stated.place, filters: stated.filters };
    if (state) list.push({ text: stated.full, state: null, request: asked });
    list.push({ text: stated.place, state, request: asked });
  }
  if (request?.place) list.push({ text: request.place, state, request });
  return list;
}

/** Every text `resolveSearch` compares with outdoor places. */
export function placeTexts(parsed: ParsedSearch): string[] {
  return [...new Set(readings(parsed, parsed.request).map((reading) => reading.text))];
}

/** What to ask Mapbox: as few calls as the readings allow. */
export function townTexts({ full, request, stated }: ParsedSearch): string[] {
  const part = request?.place ?? full;
  // "Twin Lakes" may be a town rather than lakes at Twin.
  if (request && !request.explicit) return [...new Set([full, part])];
  if (!stated) return [part];
  return request?.place && request.place !== stated.place ? [stated.full, request.place] : [stated.full];
}

function readPlace(
  parsed: ParsedSearch, request: SearchRequest | null, places: SearchPlace[], near: [number, number] | null,
  beside: [number, number] | null = null,
): Omit<ResolvedSearch, 'unsupported'> {
  const tried = readings(parsed, request).map((reading) => ({
    ...choosePlace(reading.text, reading.state, places, near, beside),
    request: reading.request,
  }));
  const suggestions = tried.find((choice) => choice.suggestions.length > 0)?.suggestions ?? [];
  const match = tried.find((choice) => choice.place);
  if (match) return { ...match, suggestions: suggestions.filter((p) => p.id !== match.place?.id) };
  const area = request && !request.place && parsed.state ? statePlace(parsed.state) : null;
  return { place: area, also: [], suggestions, request };
}

/**
 * The place and request a search means. The whole text is tried as a place
 * first, so "Hard Labor Creek" isn't a hard hike near Labor Creek. `hasBest`:
 * a trail has exactly the typed name, so its words aren't a request either.
 * `beside`: where that trail starts.
 */
export function resolveSearch(
  parsed: ParsedSearch,
  places: SearchPlace[],
  near: [number, number] | null,
  hasBest: boolean,
  picked?: SearchPlace,
  beside: [number, number] | null = null,
): ResolvedSearch {
  // Without a place of its own ("waterfalls Colorado"), a request still asks about the state.
  const request = hasBest && parsed.request?.place ? null : parsed.request;
  const unsupported = hasBest ? [] : parsed.unsupported;
  if (picked) {
    const read = readPlace(parsed, request, [picked], near);
    return { place: picked, also: [], suggestions: [], request: read.place?.id === picked.id ? read.request : request, unsupported };
  }
  // "Dog Mountain" is a trail; the places were looked up without "dog".
  if (hasBest && parsed.unsupported.length > 0) return { ...readPlace(parsed, request, [], near), unsupported };
  if (parsed.wholeState && parsed.state) {
    const whole = choosePlace(parsed.full, null, places, near);
    const towns = [whole.place, ...whole.also].filter((p): p is SearchPlace => p?.kind === 'town');
    return { place: statePlace(parsed.state), also: towns.slice(0, ALSO_MAX), suggestions: whole.suggestions, request, unsupported };
  }
  return { ...readPlace(parsed, request, places, near, beside), unsupported };
}

// --- Sections ---------------------------------------------------------------

/** Drops a repeated id, and a same name within 2 miles. The first one stays. */
export function dedupeHits(hits: TrailHit[]): TrailHit[] {
  const kept: TrailHit[] = [];
  const key = (hit: TrailHit) => nameKey(hit.name) || hit.name;
  for (const hit of hits) {
    const repeat = kept.some(
      (k) =>
        k.id === hit.id ||
        (k.point !== null && hit.point !== null && key(k) === key(hit) && distanceM(k.point, hit.point) <= REPEAT_M),
    );
    if (!repeat) kept.push(hit);
  }
  return kept;
}

/** Up to 10 well-known trails: within 40 miles, or 60 when fewer than 6 are that near. A set radius wins. */
export function pickKnown(hits: TrailHit[], radiusM: number | null): TrailHit[] {
  const close = withinRadius(hits, radiusM ?? KNOWN_NEAR_M);
  const chosen = radiusM === null && close.length < KNOWN_ENOUGH ? withinRadius(hits, MAX_RADIUS_M) : close;
  return chosen.slice(0, KNOWN_MAX);
}

/** The trails near a hiker, in two lists: those within 10 miles, and those worth driving to. Each best first. */
export interface NearMix {
  close: TrailHit[];
  drive: TrailHit[];
}

/** Splits the server's trails at 10 miles, keeping their order. One without a distance is no use here. */
export function splitNear(hits: TrailHit[], each: number): NearMix {
  const near = dedupeHits(hits.filter((hit) => hit.awayM !== null));
  return {
    close: near.filter((hit) => hit.awayM! < CLOSE_M).slice(0, each),
    drive: near.filter((hit) => hit.awayM! >= CLOSE_M).slice(0, each),
  };
}

/** One row of both: a close trail, one to drive to, and so on. When one list runs out, the other fills the row. */
export function mixNear({ close, drive }: NearMix, max: number): TrailHit[] {
  const row: TrailHit[] = [];
  for (let i = 0; row.length < max && i < Math.max(close.length, drive.length); i++) {
    if (close[i]) row.push(close[i]!);
    if (drive[i]) row.push(drive[i]!);
  }
  return row.slice(0, max);
}

interface Found {
  yours: TrailHit[];
  best: TrailHit | null;
  known: TrailHit[];
  rest: TrailHit[];
  named: TrailHit[];
}

/** Puts each trail in one section: yours, best, known, more, then named. `mixed`: known and more are the close trails and those to drive to. */
export function arrange(found: Found, radiusM: number | null, mixed = false) {
  const shown: TrailHit[] = [];
  const claim = (hits: TrailHit[], trim: (fresh: TrailHit[]) => TrailHit[] = (fresh) => fresh) => {
    const fresh = trim(dedupeHits([...shown, ...hits]).slice(shown.length));
    shown.push(...fresh);
    return fresh;
  };
  return {
    yours: claim(found.yours),
    best: claim(found.best ? [found.best] : [])[0] ?? null,
    // Already picked, best first, when it's the mix near the hiker.
    known: claim(found.known, (fresh) => (mixed ? fresh : pickKnown(fresh, radiusM))),
    more: claim(found.rest, (fresh) => fresh.slice(0, MORE_MAX)),
    named: claim(found.named),
  };
}

// --- Words ------------------------------------------------------------------

/** "0.4 mi away", "14 mi away", never "0.0". Null when the distance isn't known. */
export function awayLabel(awayM: number | null): string | null {
  if (awayM === null) return null;
  const miles = Math.max(awayM / METRES_PER_MILE, 0.1);
  const tenths = miles.toFixed(1);
  return `${Number(tenths) < 10 ? tenths : Math.round(miles)} mi away`;
}

/** Why an area shows no trails. No place means near the hiker. */
const FEET_PER_METRE = 3.28084;

function rounded(n: number): string {
  return n >= 10 ? String(Math.round(n)) : String(Number(n.toFixed(1)));
}

function rangeText(range: Range, unit: (n: number) => string): string | null {
  const { min, max } = range;
  if (min !== undefined && max !== undefined) return `${unit(min)}–${unit(max)}`.replace(/ ([a-z]+)–/, '–');
  if (max !== undefined) return `under ${unit(max)}`;
  if (min !== undefined) return `over ${unit(min)}`;
  return null;
}

const miles = (m: number) => `${rounded(m / METRES_PER_MILE)} mi`;
const feet = (m: number) => `${(Math.round((m * FEET_PER_METRE) / 50) * 50).toLocaleString('en-US')} ft`;
const hours = (min: number) => (min < 90 ? `${Math.round(min)} min` : `${rounded(min / 60)} hr`);

const SORT_WORDS: Record<Sort, string> = { closest: 'closest first', shortest: 'shortest first', longest: 'longest first', climb: 'most climb first' };

/**
 * The length, climb and time asked for, in a hiker's words: ["under 5 mi",
 * "over 2,000 ft of climb", "about 2 hr"]. Empty when none was.
 */
export function sizeWords(filters: Filters): string[] {
  const out: string[] = [];
  const length = filters.lengthM && rangeText(filters.lengthM, miles);
  const gain = filters.gainM && (filters.gainM.max !== undefined && filters.gainM.max <= 150 && filters.gainM.min === undefined ? 'flat' : rangeText(filters.gainM, feet));
  const time = filters.minutes && rangeText(filters.minutes, hours);
  if (length) out.push(length);
  if (gain) out.push(gain === 'flat' ? 'flat' : `${gain} of climb`);
  if (time) out.push(`${time} of hiking`);
  return out;
}

/** "Under 5 mi · moderate · longest first. Lengths and times are Apex’s estimates." Null with nothing to say. */
export function sizeNote(filters: Filters): string | null {
  const parts = [...sizeWords(filters), ...(filters.effort === 'moderate' ? ['moderate'] : []), ...(filters.sort ? [SORT_WORDS[filters.sort]] : [])];
  if (parts.length === 0) return null;
  const line = parts.join(' · ');
  const estimate = filters.lengthM || filters.gainM || filters.minutes ? ' Lengths and times are estimates.' : '';
  return `${line[0]!.toUpperCase()}${line.slice(1)}.${estimate}`;
}

/** When the server can't filter by size yet: said once, and the area's trails show without it. */
export const SIZE_LATER_NOTE = 'Filtering by length, climb and time comes with the next Apex update, so these are all the trails there.';

export function emptyNote(filters: Filters, place: SearchPlace | null, radiusM: number): string {
  const miles = Number((radiusM / METRES_PER_MILE).toFixed(1));
  const within = `within ${miles} ${miles === 1 ? 'mile' : 'miles'}`;
  const inState = place?.kind === 'state' ? `in ${place.label} yet` : null;
  const wanted = [filters.effort, filters.shape, filters.feature].filter(Boolean).join(' ');
  const size = sizeWords(filters);
  if (wanted || size.length > 0) return `No ${wanted ? `${wanted} ` : ''}trails${size.length > 0 ? ` ${size.join(', ')}` : ''} ${inState ?? within}.`;
  return `No trails in Apex ${inState ?? `${within} of ${place ? place.label : 'you'} yet`}.`;
}

/** A failure only shows when nothing useful came back; offline only when no call got through (a stalled one didn't). */
export function statusOf(states: CallState[], foundSomething: boolean): 'ready' | 'offline' | 'failed' {
  const asked = states.filter((state) => state !== 'skipped');
  if (foundSomething || asked.every((state) => state === 'ok' || state === 'missing')) return 'ready';
  const noneAnswered = asked.every((state) => state === 'offline' || state === 'stalled');
  return noneAnswered && asked.includes('offline') ? 'offline' : 'failed';
}
