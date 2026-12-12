/**
 * The decisions behind a trail search: which place and filters the text means,
 * and which trails go in which section. Pure, no network: `trailSearch.ts`
 * makes the calls.
 */
import { distanceM } from './catalogRoute.ts';
import { choosePlace, statePlace, type SearchPlace } from './searchPlaces.ts';
import type { Feature, Filters, ParsedSearch, SearchRequest, Unsupported } from './searchText.ts';

export interface TrailHit {
  id: string;
  name: string;
  region: string;
  tag: Feature | null;
  wellKnown: boolean;
  point: [number, number] | null; // [lon, lat]
  /** Metres in a straight line from the place searched, else from the hiker. */
  awayM: number | null;
}

/** How a call to the server or Mapbox went. `missing`: the function isn't on the server yet. */
export type CallState = 'ok' | 'skipped' | 'missing' | 'offline' | 'failed';

const METRES_PER_MILE = 1609.344;
/** 60 miles: the widest search. */
export const MAX_RADIUS_M = 96_561;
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
};
export const FOREIGN_NOTE = 'Apex covers US trails for now.';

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

/** Lower case, without accents or punctuation. Empty when nothing Latin is left. */
function nameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ.'’‘ʻʼ`]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Trails with exactly this name; "Mist" and "Mist Trail" are the same. */
function sameName(name: string, hits: TrailHit[]): TrailHit[] {
  const key = (text: string) => nameKey(text).replace(/ trail$/, '');
  const wanted = key(name);
  return wanted === '' ? [] : hits.filter((hit) => key(hit.name) === wanted);
}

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

/** Hits within a radius of a point, nearest first. One without a point is left out. */
export function nearestHits(hits: TrailHit[], from: [number, number], radiusM: number, max: number): TrailHit[] {
  return hits
    .flatMap((hit) => (hit.point ? [{ ...hit, awayM: distanceM(from, hit.point) }] : []))
    .filter((hit) => hit.awayM <= radiusM)
    .sort(byDistance)
    .slice(0, max);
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

/**
 * The place and request a search means. The whole text is tried as a place
 * first, so "Hard Labor Creek" isn't a hard hike near Labor Creek. `hasBest`:
 * a trail has exactly the typed name, so its words aren't a request either.
 */
export function resolveSearch(
  parsed: ParsedSearch,
  places: SearchPlace[],
  near: [number, number] | null,
  hasBest: boolean,
  picked?: SearchPlace,
): ResolvedSearch {
  const { full, typed, state } = parsed;
  const request = hasBest ? null : parsed.request;
  const unsupported = hasBest ? [] : parsed.unsupported;
  if (picked) {
    const named = choosePlace(full, null, [picked], near).place !== null;
    return { place: picked, also: [], suggestions: [], request: named ? null : request, unsupported };
  }
  // "Dog Mountain" is a trail; the places were looked up without "dog".
  if (hasBest && parsed.unsupported.length > 0) return { place: null, also: [], suggestions: [], request, unsupported };

  const whole = choosePlace(full, null, places, near);
  if (parsed.wholeState && state) {
    const towns = [whole.place, ...whole.also].filter((p): p is SearchPlace => p?.kind === 'town');
    return { place: statePlace(state), also: towns.slice(0, ALSO_MAX), suggestions: whole.suggestions, request, unsupported };
  }
  if (whole.place) return { ...whole, request: null, unsupported };
  if (request && !request.place) {
    return { place: state ? statePlace(state) : null, also: [], suggestions: [], request, unsupported };
  }
  const part = choosePlace(request?.place ?? typed, state, places, near);
  const suggestions = whole.suggestions.length > 0 ? whole.suggestions : part.suggestions;
  return { ...part, suggestions, request, unsupported };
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
  // No distance means a whole state: nothing to leave out.
  const within = (metres: number) => hits.filter((hit) => hit.awayM === null || hit.awayM <= metres);
  const close = within(radiusM ?? KNOWN_NEAR_M);
  const chosen = radiusM === null && close.length < KNOWN_ENOUGH ? within(MAX_RADIUS_M) : close;
  return chosen.slice(0, KNOWN_MAX);
}

interface Found {
  yours: TrailHit[];
  best: TrailHit | null;
  known: TrailHit[];
  rest: TrailHit[];
  named: TrailHit[];
}

/** Puts each trail in one section: yours, best, known, more, then named. */
export function arrange(found: Found, radiusM: number | null) {
  const shown: TrailHit[] = [];
  const claim = (hits: TrailHit[], trim: (fresh: TrailHit[]) => TrailHit[] = (fresh) => fresh) => {
    const fresh = trim(dedupeHits([...shown, ...hits]).slice(shown.length));
    shown.push(...fresh);
    return fresh;
  };
  return {
    yours: claim(found.yours),
    best: claim(found.best ? [found.best] : [])[0] ?? null,
    known: claim(found.known, (fresh) => pickKnown(fresh, radiusM)),
    more: claim(found.rest, (fresh) => fresh.slice(0, MORE_MAX)),
    named: claim(found.named),
  };
}

/** Name matches come with the distance from the hiker; beside a place, show it from there. A state has none. */
export function fromPlace(hits: TrailHit[], place: SearchPlace | null): TrailHit[] {
  if (!place) return hits;
  return hits.map((hit) => ({ ...hit, awayM: place.point && hit.point ? distanceM(place.point, hit.point) : null }));
}

// --- Words ------------------------------------------------------------------

/** "0.4 mi away", "14 mi away". Null when the distance isn't known. */
export function awayLabel(awayM: number | null): string | null {
  if (awayM === null) return null;
  const miles = awayM / METRES_PER_MILE;
  const tenths = miles.toFixed(1);
  return `${Number(tenths) < 10 ? tenths : Math.round(miles)} mi away`;
}

/** Why an area shows no trails. No place means near the hiker. */
export function emptyNote(filters: Filters, place: SearchPlace | null, radiusM: number): string {
  const miles = Number((radiusM / METRES_PER_MILE).toFixed(1));
  const within = `within ${miles} ${miles === 1 ? 'mile' : 'miles'}`;
  const inState = place?.kind === 'state' ? `in ${place.label} yet` : null;
  const wanted = [filters.effort, filters.shape, filters.feature].filter(Boolean).join(' ');
  if (wanted) return `No ${wanted} trails ${inState ?? within}.`;
  return `No trails in Apex ${inState ?? `${within} of ${place ? place.label : 'you'} yet`}.`;
}

/** A failure only shows when nothing useful came back; offline only when no call got through. */
export function statusOf(states: CallState[], foundSomething: boolean): 'ready' | 'offline' | 'failed' {
  const asked = states.filter((state) => state !== 'skipped');
  if (foundSomething || !asked.some((state) => state === 'offline' || state === 'failed')) return 'ready';
  return asked.every((state) => state === 'offline') ? 'offline' : 'failed';
}
