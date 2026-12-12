import { isOffline } from '@/lib/apiError';
import { searchCatalog } from '@/lib/catalogRemote';
import { foreignMatch, mapboxPlaces, outdoorPlaces, type SearchPlace } from '@/lib/searchPlaces';
import { parseSearch, type Filters, type ParsedSearch } from '@/lib/searchText';
import { supabase } from '@/lib/supabase';
import { searchTrails } from '@/lib/trailMatch';
import {
  arrange,
  bestHit,
  dedupeHits,
  emptyNote,
  FOREIGN_NOTE,
  fromPlace,
  MAX_RADIUS_M,
  meansNearMe,
  pickKnown,
  resolveSearch,
  statusOf,
  trailHits,
  unsupportedNotes,
  type CallState,
  type TrailHit,
} from '@/lib/trailSearchRules';
import type { Trail } from '@/types/trail';

/**
 * One trail search: places, trails around them and trails by name, from the
 * functions of migration 050 and Mapbox's place search. Nothing here logs what
 * was typed or where the hiker is.
 */

export type SearchStatus = 'ready' | 'needs-location' | 'offline' | 'failed';

export interface SearchResult {
  status: SearchStatus;
  place: SearchPlace | null;
  nearMe: boolean;
  /** Other places with the same name. */
  also: SearchPlace[];
  /** Places whose name starts with the text. */
  suggestions: SearchPlace[];
  /** Trails the hiker, or someone they follow, added. */
  yours: Trail[];
  /** The trail with exactly the typed name. */
  best: TrailHit | null;
  known: TrailHit[];
  more: TrailHit[];
  named: TrailHit[];
  notes: string[];
}

export interface SearchOptions {
  near: [number, number] | null;
  trails: Trail[];
  /** A place tapped in the list: used as it is. */
  picked?: SearchPlace;
  /** Chips. Each one set here wins over the typed word. */
  filters?: Filters;
  inTown?: boolean;
  signal?: AbortSignal;
}

const IN_TOWN_M = 8_047;
const MIN_LETTERS = 3;
const MAPBOX_MIN_LETTERS = 2;
const AREA_LIMIT = 50;
const YOURS_MAX = 8;
const SAVED_MAX = 20;

const EMPTY: SearchResult = {
  status: 'ready', place: null, nearMe: false, also: [], suggestions: [],
  yours: [], best: null, known: [], more: [], named: [], notes: [],
};

// --- Calls ------------------------------------------------------------------

interface Answer {
  data: unknown;
  state: CallState;
}
interface HitAnswer {
  hits: TrailHit[];
  state: CallState;
}
const SKIPPED: Answer = { data: null, state: 'skipped' };

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw Object.assign(new Error('Search aborted'), { name: 'AbortError' });
}

const troubleOf = (error: unknown): CallState => (isOffline(error) ? 'offline' : 'failed');

async function callServer(fn: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<Answer> {
  if (!supabase) return { data: null, state: 'missing' };
  let answer: Answer;
  try {
    const call = supabase.rpc(fn, args);
    const { data, error } = await (signal ? call.abortSignal(signal) : call);
    if (!error) answer = { data, state: 'ok' };
    else answer = { data: null, state: error.code === 'PGRST202' ? 'missing' : troubleOf(error) };
  } catch (error) {
    answer = { data: null, state: troubleOf(error) };
  }
  throwIfAborted(signal);
  return answer;
}

/** Towns matching the text, anywhere in the world. Mapbox gets a rough location only. */
async function askMapbox(text: string, near: [number, number] | null, signal?: AbortSignal): Promise<Answer> {
  const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
  if (!token || text.length < MAPBOX_MIN_LETTERS) return SKIPPED;
  const params = new URLSearchParams({
    q: text,
    types: 'place,locality',
    autocomplete: 'true',
    limit: '5',
    access_token: token,
  });
  if (near) params.set('proximity', near.map((degrees) => degrees.toFixed(2)).join(','));
  let answer: Answer;
  try {
    const res = await fetch(`https://api.mapbox.com/search/geocode/v6/forward?${params}`, { signal });
    answer = res.ok ? { data: await res.json(), state: 'ok' } : { data: null, state: 'failed' };
  } catch (error) {
    answer = { data: null, state: troubleOf(error) };
  }
  throwIfAborted(signal);
  return answer;
}

async function findPlaces(text: string, options: SearchOptions): Promise<Answer> {
  if (text.length < MIN_LETTERS) return SKIPPED;
  const [lon, lat] = options.near ?? [null, null];
  return callServer('find_places', { q: text, near_lon: lon, near_lat: lat, lim: 10 }, options.signal);
}

/** Trails by name. Before migration 050 is on the server, the older search answers. */
async function findNames(text: string, state: string | null, options: SearchOptions): Promise<HitAnswer> {
  if (text.length < MIN_LETTERS) return { hits: [], state: 'skipped' };
  const { near, signal } = options;
  const [lon, lat] = near ?? [null, null];
  const answer = await callServer('search_trails', { q: text, st: state, near_lon: lon, near_lat: lat, lim: 30 }, signal);
  if (answer.state !== 'missing') return { hits: trailHits(answer.data), state: answer.state };
  const old = await searchCatalog(state ? `${text} ${state}` : text, near);
  throwIfAborted(signal);
  const hits = old.map(({ id, name, region, away_m }) => ({
    id, name, region, tag: null, wellKnown: false, point: null, awayM: away_m,
  }));
  return { hits, state: 'missing' };
}

/** A point with a radius, or a whole state. */
interface Area {
  point: [number, number] | null;
  state: string | null;
}

async function trailsIn(
  area: Area, radiusM: number, known: true | null, filters: Filters, limit: number, signal?: AbortSignal,
): Promise<HitAnswer> {
  const answer = await callServer('trails_by_place', {
    lon: area.point?.[0] ?? null,
    lat: area.point?.[1] ?? null,
    radius_m: radiusM,
    st: area.state,
    known,
    feature: filters.feature ?? null,
    effort: filters.effort ?? null,
    shape: filters.shape ?? null,
    lim: limit,
  }, signal);
  return { hits: trailHits(answer.data), state: answer.state };
}

// --- Lookups ----------------------------------------------------------------

interface Lookup {
  places: SearchPlace[];
  mapbox: unknown;
  /** The text Mapbox was asked. */
  asked: string;
  states: CallState[];
}

async function lookUpPlaces(parsed: ParsedSearch, options: SearchOptions): Promise<Lookup> {
  const { full, typed, request } = parsed;
  if (options.picked) return { places: [], mapbox: null, asked: '', states: [] };
  const asked = request?.place ?? full;
  // What resolveSearch compares: the whole text, then the part that names a place.
  const texts = [...new Set([full, request ? (request.place ?? full) : typed])];
  const [mapbox, ...found] = await Promise.all([
    askMapbox(asked, options.near, options.signal),
    ...texts.map((text) => findPlaces(text, options)),
  ]);
  return {
    places: [...mapboxPlaces(mapbox.data), ...found.flatMap((answer) => outdoorPlaces(answer.data))],
    mapbox: mapbox.data,
    asked,
    states: [mapbox.state, ...found.map((answer) => answer.state)],
  };
}

interface Names {
  best: TrailHit | null;
  hits: TrailHit[];
  states: CallState[];
}

async function lookUpNames(parsed: ParsedSearch, options: SearchOptions): Promise<Names> {
  const { name, full, typed, state, wholeState, unsupported } = parsed;
  const none: HitAnswer = { hits: [], state: 'skipped' };
  const [whole, inState, asTyped] = await Promise.all([
    findNames(full, null, options),
    state && !wholeState ? findNames(typed, state, options) : none,
    // `full` has lost words such as "dog", which "Dog Mountain" needs.
    unsupported.length > 0 ? findNames(name, null, options) : none,
  ]);
  const hits = [...whole.hits, ...inState.hits];
  const best = bestHit(name, [...hits, ...asTyped.hits]);
  return {
    best,
    hits: best && unsupported.length > 0 ? asTyped.hits : hits,
    states: [whole.state, inState.state, asTyped.state],
  };
}

interface AreaTrails {
  known: TrailHit[];
  rest: TrailHit[];
  states: CallState[];
  /** Nothing came back, and the full list failed, so it may not be empty. */
  down: boolean;
  note: string | null;
}

async function lookUpArea(
  place: SearchPlace | null, area: Area, radiusM: number | null, filters: Filters, options: SearchOptions,
): Promise<AreaTrails> {
  const knownRadiusM = options.inTown ? IN_TOWN_M : MAX_RADIUS_M;
  const restRadiusM = radiusM ?? MAX_RADIUS_M;
  const [known, rest] = await Promise.all([
    trailsIn(area, knownRadiusM, true, filters, AREA_LIMIT, options.signal),
    // Well-known trails too, so one that doesn't fit the first list isn't lost.
    trailsIn(area, restRadiusM, null, filters, AREA_LIMIT, options.signal),
  ]);
  const found = known.hits.length + rest.hits.length > 0;
  return {
    known: known.hits,
    rest: rest.hits,
    states: rest.state === 'ok' ? ['ok'] : [known.state, rest.state],
    down: !found && rest.state !== 'ok',
    note: !found && rest.state === 'ok' ? emptyNote(filters, place, restRadiusM) : null,
  };
}

// --- On the phone -----------------------------------------------------------

function savedHit(trail: Trail): TrailHit {
  const start = trail.trailhead ?? trail.path.coordinates[0];
  return {
    id: trail.id, name: trail.name, region: trail.region, tag: null, wellKnown: false,
    point: start ? [start[0], start[1]] : null, awayM: null,
  };
}

/** Trails on the phone matching the text as typed, else without its filler words. */
function onPhone(trails: Trail[], parsed: ParsedSearch, limit: number): Trail[] {
  const asTyped = searchTrails(trails, parsed.name, limit);
  return asTyped.length > 0 || meansNearMe(parsed) ? asTyped : searchTrails(trails, parsed.full, limit);
}

const yoursIn = (parsed: ParsedSearch, trails: Trail[]) =>
  onPhone(trails.filter((trail) => trail.source === 'user'), parsed, YOURS_MAX);

const savedIn = (parsed: ParsedSearch, trails: Trail[]) =>
  onPhone(trails.filter((trail) => trail.source !== 'user'), parsed, SAVED_MAX).map(savedHit);

// --- The search -------------------------------------------------------------

const radiusOf = (asked: number | null | undefined, options: SearchOptions) => (options.inTown ? IN_TOWN_M : (asked ?? null));

/** The sections of a result, each trail in one of them. */
function sections(
  yours: Trail[], names: { best: TrailHit | null; hits: TrailHit[] }, area: AreaTrails | null, radiusM: number | null,
): Pick<SearchResult, 'yours' | 'best' | 'known' | 'more' | 'named'> {
  const placed = arrange(
    { yours: yours.map(savedHit), best: names.best, known: area?.known ?? [], rest: area?.rest ?? [], named: names.hits },
    radiusM,
  );
  const kept = new Set(placed.yours.map((hit) => hit.id));
  return { ...placed, yours: yours.filter((trail) => kept.has(trail.id)) };
}

async function searchNearMe(parsed: ParsedSearch, options: SearchOptions): Promise<SearchResult> {
  const yours = yoursIn(parsed, options.trails);
  const notes = unsupportedNotes(parsed.unsupported);
  if (!options.near) return { ...EMPTY, status: 'needs-location', nearMe: true, yours, notes };

  const radiusM = radiusOf(parsed.request?.radiusM, options);
  const filters = { ...parsed.request?.filters, ...options.filters };
  const area = await lookUpArea(null, { point: options.near, state: null }, radiusM, filters, options);
  // Nothing else can answer "near me", so a server without the function is a failure.
  const status = statusOf(area.states.map((state) => (state === 'missing' ? 'failed' : state)), !area.down);
  const hits = status === 'offline' ? savedIn(parsed, options.trails) : [];
  return {
    ...EMPTY,
    ...sections(yours, { best: null, hits }, area, radiusM),
    status,
    nearMe: true,
    notes: area.note ? [...notes, area.note] : notes,
  };
}

async function searchPlaceAndNames(parsed: ParsedSearch, options: SearchOptions): Promise<SearchResult> {
  const { near, picked, trails } = options;
  const [lookup, names] = await Promise.all([lookUpPlaces(parsed, options), lookUpNames(parsed, options)]);
  const { place, also, suggestions, request, unsupported } = resolveSearch(parsed, lookup.places, near, names.best !== null, picked);

  const radiusM = place?.kind === 'state' ? null : radiusOf(request?.radiusM, options);
  const filters = { ...request?.filters, ...options.filters };
  const where: Area | null =
    place?.kind === 'state' ? { point: null, state: place.state } : place?.point ? { point: place.point, state: null } : null;
  const area = where ? await lookUpArea(place, where, radiusM, filters, options) : null;

  // "waterfalls near Denver" was answered by the place; trail names are no help there.
  const answered = request !== null && area !== null && !area.down;
  const hits = answered ? [] : names.hits;
  const found = names.best !== null || hits.length > 0 || (area !== null && area.known.length + area.rest.length > 0);
  const states = [...(place ? [] : lookup.states), ...(answered ? [] : names.states), ...(area?.states ?? [])];
  const status = statusOf(states, found);

  const misread = names.best !== null && (parsed.request !== null || parsed.unsupported.length > 0);
  const notes = unsupportedNotes(unsupported);
  if (!place && !misread && foreignMatch(lookup.asked, lookup.mapbox)) notes.push(FOREIGN_NOTE);
  if (area?.note) notes.push(area.note);

  const byName = {
    best: names.best && (fromPlace([names.best], place)[0] ?? null),
    hits: fromPlace(status === 'offline' ? savedIn(parsed, trails) : hits, place),
  };
  return {
    ...sections(yoursIn(parsed, trails), byName, area, radiusM),
    status, place, nearMe: false, also, suggestions, notes,
  };
}

/** Runs what was typed. Rejects with an AbortError when `signal` is aborted; anything else is a status. */
export async function runSearch(text: string, options: SearchOptions): Promise<SearchResult> {
  throwIfAborted(options.signal);
  const parsed = parseSearch(text);
  if (!options.picked && meansNearMe(parsed)) return searchNearMe(parsed, options);
  return searchPlaceAndNames(parsed, options);
}

/**
 * Trails near a point: the well-known ones (at most 10), or the nearest of any
 * kind. Empty when the server can't answer.
 */
export async function trailsNear(
  point: [number, number],
  options: { known?: boolean; limit?: number } = {},
): Promise<TrailHit[]> {
  const { known = false, limit = 20 } = options;
  const area = { point, state: null };
  const { hits } = await trailsIn(area, MAX_RADIUS_M, known ? true : null, {}, known ? AREA_LIMIT : limit);
  const unique = dedupeHits(hits);
  return (known ? pickKnown(unique, null) : unique).slice(0, limit);
}
