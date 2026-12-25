import { isOffline } from '@/lib/apiError';
import { askCatalog } from '@/lib/catalogRemote';
import { foreignMatch, mapboxPlaces, outdoorPlaces, type SearchPlace } from '@/lib/searchPlaces';
import { hasSizeFilter, parseSearch, type Filters, type ParsedSearch } from '@/lib/searchText';
import { supabase } from '@/lib/supabase';
import { searchTrails } from '@/lib/trailMatch';
import {
  arrange,
  CLOSE_M,
  bestHit,
  containing,
  dedupeHits,
  emptyNote,
  SIZE_LATER_NOTE,
  sizeNote,
  splitNear,
  exactHits,
  FOREIGN_NOTE,
  isFarFetched,
  MAX_RADIUS_M,
  measured,
  meansNearMe,
  nameTexts,
  nearestHits,
  pickKnown,
  placeTexts,
  resolveSearch,
  saysTrail,
  statusOf,
  townTexts,
  trailHits,
  unsupportedNotes,
  withinRadius,
  type CallState,
  type NearMix,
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
  /**
   * `needs-location` can still carry `best` and `named`: "Lake Trail" asks for
   * the hiker's location to show lakes, and also finds trails of that name.
   */
  status: SearchStatus;
  place: SearchPlace | null;
  nearMe: boolean;
  /** Other places with the same name. */
  also: SearchPlace[];
  /** Places whose name starts with the text. */
  suggestions: SearchPlace[];
  /** While a place is half typed ("Denv"): the best few trails of the first suggestion, so trails show before the name is done. */
  preview: { place: SearchPlace; trails: TrailHit[] } | null;
  /** Trails the hiker, or someone they follow, added. */
  yours: Trail[];
  /** The trail with exactly the typed name. */
  best: TrailHit | null;
  known: TrailHit[];
  more: TrailHit[];
  /** Plain "near me": `known` holds the trails within 10 miles and `more` those worth driving to. */
  mixed: boolean;
  named: TrailHit[];
  notes: string[];
  /** The filters the text asked for, before any chip. Empty when its words were a name ("Short Hills"). */
  asked: Filters;
  /** The place's trails, or those near the hiker, couldn't be loaded, so `known` and `more` being empty means nothing. */
  areaDown: boolean;
}

export interface SearchOptions {
  near: [number, number] | null;
  trails: Trail[];
  /** A place tapped in the list: used as it is. */
  picked?: SearchPlace;
  /** Chips. Each one set here wins over the typed word. */
  filters?: Filters;
  inTown?: boolean;
  /** A distance chip, in metres. Wins over a distance in the text; In town wins over it. */
  withinM?: number | null;
  signal?: AbortSignal;
}

const IN_TOWN_M = 8_047;
const MIN_LETTERS = 3;
const MAPBOX_MIN_LETTERS = 2;
const MAPBOX_WAIT_MS = 3000;
/** A hung connection would otherwise keep the search waiting for a minute. */
const SERVER_WAIT_MS = 8000;
const AREA_LIMIT = 50;
const YOURS_MAX = 8;
const SAVED_MAX = 20;

const EMPTY: SearchResult = {
  status: 'ready', place: null, nearMe: false, also: [], suggestions: [], preview: null,
  yours: [], best: null, known: [], more: [], mixed: false, named: [], notes: [], asked: {}, areaDown: false,
};
const PREVIEW_MAX = 3;
/** Trails in each half of a plain "near me". */
const MIX_SEARCH = 20;

// --- Calls ------------------------------------------------------------------

interface Answer {
  data: unknown;
  state: CallState;
}
export interface HitAnswer {
  hits: TrailHit[];
  state: CallState;
}
const SKIPPED: Answer = { data: null, state: 'skipped' };

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw Object.assign(new Error('Search aborted'), { name: 'AbortError' });
}

class StoppedError extends Error {}

function troubleOf(error: unknown): CallState {
  if (error instanceof StoppedError) return 'stalled';
  return isOffline(error) ? 'offline' : 'failed';
}

/** Runs a request that stops, and rejects, when the time is up or `signal` is aborted. */
async function withinTime<T>(ms: number, signal: AbortSignal | undefined, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let stop = () => {};
  const stopped = new Promise<never>((_, reject) => {
    stop = () => {
      reject(new StoppedError('Request stopped'));
      controller.abort();
    };
  });
  const timer = setTimeout(stop, ms);
  signal?.addEventListener('abort', stop);
  try {
    return await Promise.race([run(controller.signal), stopped]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

async function callServer(fn: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<Answer> {
  const server = supabase;
  if (!server) return { data: null, state: 'missing' };
  let answer: Answer;
  try {
    answer = await withinTime(SERVER_WAIT_MS, signal, async (stop): Promise<Answer> => {
      const { data, error } = await server.rpc(fn, args).abortSignal(stop);
      if (!error) return { data, state: 'ok' };
      return { data: null, state: error.code === 'PGRST202' ? 'missing' : troubleOf(error) };
    });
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
    answer = await withinTime(MAPBOX_WAIT_MS, signal, async (stop): Promise<Answer> => {
      const res = await fetch(`https://api.mapbox.com/search/geocode/v6/forward?${params}`, { signal: stop });
      return res.ok ? { data: await res.json(), state: 'ok' } : { data: null, state: 'failed' };
    });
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

/** Trails by name from the search that came before migration 050: no tags, nothing well known. */
async function findNamesOld(text: string, near: [number, number] | null, signal?: AbortSignal): Promise<HitAnswer> {
  try {
    const { hits, error } = await withinTime(SERVER_WAIT_MS, signal, (stop) => askCatalog(text, near, stop));
    if (error) return { hits: [], state: troubleOf(error) };
    return {
      hits: hits.map(({ id, name, region, away_m }) => ({
        id, name, region, tag: null, wellKnown: false, point: null, awayM: away_m,
      })),
      state: 'missing',
    };
  } catch (error) {
    return { hits: [], state: troubleOf(error) };
  }
}

/** Trails by name. Before migration 050 is on the server, the older search answers. */
async function findNames(text: string, state: string | null, options: SearchOptions): Promise<HitAnswer> {
  if (text.length < MIN_LETTERS) return { hits: [], state: 'skipped' };
  const { near, signal } = options;
  const [lon, lat] = near ?? [null, null];
  const answer = await callServer('search_trails', { q: text, st: state, near_lon: lon, near_lat: lat, lim: 30 }, signal);
  if (answer.state !== 'missing') return { hits: trailHits(answer.data), state: answer.state };
  const old = await findNamesOld(state ? `${text} ${state}` : text, near, signal);
  throwIfAborted(signal);
  return old;
}

/** A point with a radius, or a whole state. */
interface Area {
  point: [number, number] | null;
  state: string | null;
}

/** Set when this phone asked for a size filter and the server can't do it yet (before 055). */
interface SizedAnswer extends HitAnswer {
  sizeDropped?: boolean;
}

async function trailsIn(
  area: Area, radiusM: number, known: true | null, filters: Filters, limit: number, signal?: AbortSignal,
): Promise<SizedAnswer> {
  const base = {
    lon: area.point?.[0] ?? null,
    lat: area.point?.[1] ?? null,
    radius_m: radiusM,
    st: area.state,
    known,
    feature: filters.feature ?? null,
    shape: filters.shape ?? null,
    lim: limit,
  };
  if (hasSizeFilter(filters)) {
    const sized = await callServer('find_trails', {
      ...base,
      effort: filters.effort ?? null,
      min_km: filters.lengthM?.min != null ? filters.lengthM.min / 1000 : null,
      max_km: filters.lengthM?.max != null ? filters.lengthM.max / 1000 : null,
      min_gain_m: filters.gainM?.min ?? null,
      max_gain_m: filters.gainM?.max ?? null,
      min_minutes: filters.minutes?.min ?? null,
      max_minutes: filters.minutes?.max ?? null,
      sort: filters.sort ?? null,
    }, signal);
    if (sized.state !== 'missing') return { hits: trailHits(sized.data), state: sized.state };
  }
  // trails_by_place (053) knows only easier and harder.
  const effort = filters.effort === 'moderate' ? null : filters.effort ?? null;
  const answer = await callServer('trails_by_place', { ...base, effort }, signal);
  return { hits: trailHits(answer.data), state: answer.state, sizeDropped: hasSizeFilter(filters) };
}

// --- Lookups ----------------------------------------------------------------

interface Lookup {
  places: SearchPlace[];
  /** The text is a place outside the US. */
  foreign: boolean;
  states: CallState[];
}

async function lookUpPlaces(parsed: ParsedSearch, options: SearchOptions): Promise<Lookup> {
  if (options.picked) return { places: [], foreign: false, states: [] };
  const asked = townTexts(parsed);
  const [towns, outdoors] = await Promise.all([
    Promise.all(asked.map((text) => askMapbox(text, options.near, options.signal))),
    Promise.all(placeTexts(parsed).map((text) => findPlaces(text, options))),
  ]);
  const places = [...towns.flatMap((answer) => mapboxPlaces(answer.data)), ...outdoors.flatMap((answer) => outdoorPlaces(answer.data))];
  return {
    places: [...new Map(places.map((place) => [place.id, place])).values()],
    foreign: asked.some((text, i) => foreignMatch(text, towns[i]?.data)),
    states: [...towns, ...outdoors].map((answer) => answer.state),
  };
}

interface Names {
  best: TrailHit | null;
  hits: TrailHit[];
  states: CallState[];
}

async function lookUpNames(parsed: ParsedSearch, options: SearchOptions): Promise<Names> {
  const { name, full, typed, bare, wholeState, request, unsupported } = parsed;
  const state = wholeState ? null : parsed.state;
  const none: HitAnswer = { hits: [], state: 'skipped' };
  const [whole, inState, asTyped] = await Promise.all([
    findNames(full, null, options),
    state ? findNames(typed, state, options) : none,
    // `full` has lost words such as "dog", which "Dog Mountain" needs.
    unsupported.length > 0 ? findNames(bare, state, options) : none,
  ]);
  const named = containing([bare], asTyped.hits);
  const hits = [...named, ...whole.hits, ...inState.hits];
  // "Stone Mountain, GA" is the trail of that name there. In "waterfalls in Colorado" the words left aren't a name.
  const there = request?.explicit ? null : bestHit(bare, [...named, ...inState.hits]);
  return {
    best: bestHit(name, hits) ?? there,
    hits,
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
  mixed?: boolean;
}

async function lookUpArea(
  place: SearchPlace | null, area: Area, radiusM: number | null, filters: Filters, options: SearchOptions,
): Promise<AreaTrails> {
  const reachM = Math.min(radiusM ?? MAX_RADIUS_M, MAX_RADIUS_M);
  const [knownAnswer, restAnswer] = await Promise.all([
    trailsIn(area, reachM, true, filters, AREA_LIMIT, options.signal),
    // Well-known trails too, so one that doesn't fit the first list isn't lost.
    trailsIn(area, reachM, null, filters, AREA_LIMIT, options.signal),
  ]);
  const known = withinRadius(knownAnswer.hits, reachM);
  const rest = withinRadius(restAnswer.hits, reachM);
  const found = known.length + rest.length > 0;
  const complete = restAnswer.state === 'ok';
  const dropped = knownAnswer.sizeDropped === true || restAnswer.sizeDropped === true;
  // What the size words asked for, said above the list; or that this server can't do them yet.
  const said = found ? (dropped ? SIZE_LATER_NOTE : sizeNote(filters)) : null;
  return {
    known,
    rest,
    states: complete ? ['ok'] : [knownAnswer.state, restAnswer.state],
    down: !found && !complete,
    note: !found && complete ? emptyNote(filters, place, reachM) : said,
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

/** Trails on the phone matching the text as typed, else (not for "near me") without its filler words. */
function onPhone(trails: Trail[], parsed: ParsedSearch, limit: number): Trail[] {
  const asTyped = searchTrails(trails, parsed.name, limit);
  return asTyped.length > 0 || meansNearMe(parsed) ? asTyped : searchTrails(trails, parsed.full, limit);
}

const yoursIn = (parsed: ParsedSearch, trails: Trail[]) =>
  onPhone(trails.filter((trail) => trail.source === 'user'), parsed, YOURS_MAX);

const savedIn = (parsed: ParsedSearch, trails: Trail[]) =>
  onPhone(trails.filter((trail) => trail.source !== 'user'), parsed, SAVED_MAX).map(savedHit);

// --- The search -------------------------------------------------------------

const radiusOf = (asked: number | null | undefined, options: SearchOptions) =>
  options.inTown ? IN_TOWN_M : (options.withinM ?? asked ?? null);

/** The sections of a result, each trail in one of them. */
function sections(
  yours: Trail[], names: { best: TrailHit | null; hits: TrailHit[] }, area: AreaTrails | null, radiusM: number | null,
): Pick<SearchResult, 'yours' | 'best' | 'known' | 'more' | 'mixed' | 'named'> {
  const mixed = area?.mixed === true;
  const placed = arrange(
    { yours: yours.map(savedHit), best: names.best, known: area?.known ?? [], rest: area?.rest ?? [], named: names.hits },
    radiusM,
    mixed,
  );
  const kept = new Set(placed.yours.map((hit) => hit.id));
  return { ...placed, mixed, yours: yours.filter((trail) => kept.has(trail.id)) };
}

/**
 * The well-known trails of the place most likely meant, while it is still
 * being typed. Nothing when the place has none, or the call fails: the
 * place rows are still there to tap.
 */
async function previewOf(place: SearchPlace | undefined, options: SearchOptions): Promise<SearchResult['preview']> {
  if (!place) return null;
  const where: Area | null =
    place.kind === 'state' ? { point: null, state: place.state } : place.point ? { point: place.point, state: null } : null;
  if (!where) return null;
  const { hits, state } = await trailsIn(where, MAX_RADIUS_M, true, {}, AREA_LIMIT, options.signal);
  if (state !== 'ok') return null;
  const trails = pickKnown(dedupeHits(hits), where.point ? null : MAX_RADIUS_M).slice(0, PREVIEW_MAX);
  return trails.length > 0 ? { place, trails } : null;
}

/** "Lake Trail" may be a name: trails with exactly that name. "lakes near me" and "trails" are not. */
async function lookUpExact(parsed: ParsedSearch, options: SearchOptions): Promise<HitAnswer> {
  if (!parsed.request || parsed.request.explicit) return { hits: [], state: 'skipped' };
  const { hits, state } = await findNames(parsed.name, null, options);
  return { hits: exactHits(parsed.name, hits), state };
}

/**
 * Without an answer, near the hiker: saved trails of exactly the typed name when it may
 * be one ("Lake Trail"), then those nearby. A saved trail doesn't say if it
 * fits a filter, so a stated filter ("lakes near me") or a chip leaves none nearby.
 */
function savedNear(parsed: ParsedSearch, options: SearchOptions): TrailHit[] {
  const { near, trails } = options;
  const { name, request } = parsed;
  const maybeName = request !== null && !request.explicit;
  const filters = { ...(maybeName ? {} : request?.filters), ...options.filters };
  const radiusM = radiusOf(request?.radiusM, options) ?? MAX_RADIUS_M;
  const saved = trails.filter((trail) => trail.source !== 'user').map(savedHit);
  const named = maybeName ? exactHits(name, measured(saved, near)) : [];
  const filtered = filters.feature || filters.effort || filters.shape || hasSizeFilter(filters);
  const nearby = near && !filtered ? nearestHits(saved, near, radiusM, SAVED_MAX) : [];
  return dedupeHits([...named, ...nearby]).slice(0, SAVED_MAX);
}

/** The mix from migration 063. */
async function askMix([lon, lat]: [number, number], each: number, signal?: AbortSignal): Promise<NearMix & { state: CallState }> {
  const answer = await callServer('trails_near_mix', { lon, lat, each }, signal);
  return { ...splitNear(trailHits(answer.data), each), state: answer.state };
}

/** Plain "near me": the best close trails and the best to drive to. Null when the ordinary lookup should answer instead. */
async function lookUpMix(near: [number, number], signal?: AbortSignal): Promise<AreaTrails | null> {
  const { close, drive, state } = await askMix(near, MIX_SEARCH, signal);
  // No connection: a second lookup would only make the hiker wait twice.
  if (state === 'offline' || state === 'stalled') return { known: [], rest: [], states: [state], down: true, note: null };
  if (state !== 'ok' || close.length + drive.length === 0) return null;
  return { known: close, rest: drive, states: ['ok'], down: false, note: null, mixed: true };
}

async function searchNearMe(parsed: ParsedSearch, options: SearchOptions): Promise<SearchResult> {
  const { near, trails } = options;
  const yours = yoursIn(parsed, trails);
  if (!near) {
    const { hits, state } = await lookUpExact(parsed, options);
    const offline = state === 'offline';
    const down = offline || state === 'stalled' || state === 'failed';
    return {
      ...EMPTY,
      ...sections(yours, { best: hits[0] ?? null, hits: down ? savedNear(parsed, options) : hits }, null, null),
      status: offline ? 'offline' : 'needs-location',
      nearMe: true,
      notes: unsupportedNotes(hits.length > 0 ? [] : parsed.unsupported),
      asked: parsed.request?.filters ?? {},
    };
  }

  const radiusM = radiusOf(parsed.request?.radiusM, options);
  const filters = { ...parsed.request?.filters, ...options.filters };
  const plain = radiusM === null && !filters.feature && !filters.effort && !filters.shape && !hasSizeFilter(filters);
  const everything = () => lookUpArea(null, { point: near, state: null }, radiusM, filters, options);
  const [area, names] = await Promise.all([
    plain ? lookUpMix(near, options.signal).then((mix) => mix ?? everything()) : everything(),
    lookUpExact(parsed, options),
  ]);
  // Nothing else can answer "near me", so a server without the function is a failure.
  const areaStates = area.states.map((state): CallState => (state === 'missing' ? 'failed' : state));
  const status = statusOf([...areaStates, names.state], !area.down || names.hits.length > 0);
  const hits = status !== 'ready' ? savedNear(parsed, options) : names.hits;
  const notes = unsupportedNotes(names.hits.length > 0 ? [] : parsed.unsupported);
  const nearest = names.hits[0] ?? null;
  const best = nearest && area.known.length + area.rest.length > 0 && isFarFetched(nearest) ? null : nearest;
  return {
    ...EMPTY,
    ...sections(yours, { best, hits }, area, radiusM),
    status,
    nearMe: true,
    notes: area.note ? [...notes, area.note] : notes,
    asked: parsed.request?.filters ?? {},
    areaDown: area.down,
  };
}

async function searchPlaceAndNames(parsed: ParsedSearch, options: SearchOptions): Promise<SearchResult> {
  const { near, picked, trails } = options;
  const [lookup, names] = await Promise.all([lookUpPlaces(parsed, options), lookUpNames(parsed, options)]);
  const { place, also, suggestions, request, unsupported } = resolveSearch(
    parsed, lookup.places, near, names.best !== null, picked, names.best?.point,
  );

  const radiusM = place?.kind === 'state' ? null : radiusOf(request?.radiusM, options);
  const filters = { ...request?.filters, ...options.filters };
  const where: Area | null =
    place?.kind === 'state' ? { point: null, state: place.state } : place?.point ? { point: place.point, state: null } : null;
  // A place half typed: its best trails come along with its row.
  const [area, preview] = await Promise.all([
    where ? lookUpArea(place, where, radiusM, filters, options) : null,
    place || picked ? null : previewOf(suggestions[0], options),
  ]);

  // "waterfalls near Denver" was answered by the place; trail names are no help there.
  // "Denver" and "Chicago Lakes" may be names too, so trails of that name stay, but not
  // the server's other matches: trails in a town of that name, and look-alikes.
  const answered = place !== null && area !== null && !area.down;
  const settled = answered && request?.explicit === true;
  const hits = settled ? [] : answered ? containing(nameTexts(parsed, place), names.hits) : names.hits;
  const found = names.best !== null || hits.length > 0 || (area !== null && area.known.length + area.rest.length > 0);
  const states = [...(area ? [] : lookup.states), ...(settled ? [] : names.states), ...(area?.states ?? [])];
  const status = statusOf(states, found);

  const misread = names.best !== null && (parsed.request !== null || parsed.unsupported.length > 0);
  const notes = unsupportedNotes(unsupported);
  if (!place && !misread && lookup.foreign) notes.push(FOREIGN_NOTE);
  if (area?.note) notes.push(area.note);

  // Name matches keep their distance from the hiker, or none. How far-fetched one is counts from the place.
  const { best } = names;
  const fromPlace = best && place ? measured([best], place.point)[0]! : best;
  const farFetched =
    fromPlace !== null && area !== null && area.known.length + area.rest.length > 0 && isFarFetched(fromPlace) && !saysTrail(parsed.name, fromPlace);
  const others = status !== 'ready' ? savedIn(parsed, trails) : hits;
  const byName = { best: farFetched ? null : best, hits: farFetched && best ? [best, ...others] : others };
  return {
    ...sections(yoursIn(parsed, trails), byName, area, radiusM),
    status, place, nearMe: false, also, suggestions, preview, notes,
    asked: request?.filters ?? {},
    areaDown: area?.down ?? false,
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
 * kind. `state` tells a failed lookup from a place with no trails.
 */
export async function trailsNear(
  point: [number, number],
  options: { known?: boolean; limit?: number; filters?: Filters; radiusM?: number } = {},
): Promise<HitAnswer> {
  const { known = false, limit = 20, filters = {}, radiusM = MAX_RADIUS_M } = options;
  const area = { point, state: null };
  const { hits, state } = await trailsIn(area, radiusM, known ? true : null, filters, known ? AREA_LIMIT : limit);
  const unique = dedupeHits(hits);
  return { hits: (known ? pickKnown(unique, null) : unique).slice(0, limit), state };
}

/**
 * The best trails within 10 miles, and the best further out (at most 60), from
 * migration 063. Before it is on the server: the nearest ones, and the
 * well-known ones.
 */
export async function trailsMix(point: [number, number], each = 10, signal?: AbortSignal): Promise<NearMix & { state: CallState }> {
  const mix = await askMix(point, each, signal);
  if (mix.state !== 'missing') return mix;
  const [near, known] = await Promise.all([trailsNear(point, { limit: each, radiusM: CLOSE_M }), trailsNear(point, { known: true })]);
  return { ...splitNear([...near.hits, ...known.hits], each), state: near.state === 'ok' ? known.state : near.state };
}
