/**
 * Which place a trail search means. Mapbox towns and database outdoor places
 * come in as one shape; `choosePlace` picks the one the hiker most likely typed.
 */
import { distanceM } from './catalogRoute.ts';
import { spellMount } from './mountWords.ts';
import { formatPlace, US_STATES } from './placeLabel.ts';

export interface SearchPlace {
  id: string;
  name: string;
  label: string; // "Denver, CO"
  kind: 'town' | 'state' | 'outdoors';
  state: string | null;
  point: [number, number] | null; // [lon, lat]
  languages: number;
}

const MILE_M = 1609.344;
const NEAR_M = 100 * MILE_M;
const TWIN_M = 5 * MILE_M;
/** A trail of a lake's or peak's name can start this far from it. */
const BESIDE_M = 10 * MILE_M;
const KNOWN_LANGUAGES = 10;
const ALSO_MAX = 3;
const SUGGESTIONS_MAX = 5;

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : null);
const num = (v: unknown): number | null => {
  if (typeof v === 'string' ? v.trim() === '' : typeof v !== 'number') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const pair = (lon: unknown, lat: unknown): [number, number] | null => {
  const a = num(lon);
  const b = num(lat);
  return a === null || b === null ? null : [a, b];
};

/** Lower case, accents, periods and apostrophes gone, spaces squeezed. */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.'’‘`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const foldName = (name: string): string => fold(spellMount(name));

/** What an exact match compares: folded, "mt" as "mount", without a trailing "national park", "national park and preserve" or "state park". */
function exactKey(text: string): string {
  return foldName(text).replace(/ (national park and preserve|national park|state park)$/, '');
}

interface Feature {
  geometry?: { coordinates?: unknown[] };
  properties?: {
    mapbox_id?: unknown;
    name?: unknown;
    coordinates?: { longitude?: unknown; latitude?: unknown };
    context?: { region?: { region_code?: unknown }; country?: { country_code?: unknown } };
  };
  id?: unknown;
}

function features(json: unknown): Feature[] {
  const list = (json as { features?: unknown })?.features;
  return Array.isArray(list) ? (list.filter((f) => f && typeof f === 'object') as Feature[]) : [];
}

const countryOf = (f: Feature): string | null => str(f.properties?.context?.country?.country_code)?.toUpperCase() ?? null;

/** US towns from a Mapbox Geocoding v6 result, in Mapbox's order. */
export function mapboxPlaces(json: unknown): SearchPlace[] {
  const out: SearchPlace[] = [];
  for (const f of features(json)) {
    const p = f.properties;
    const name = str(p?.name);
    if (!name || countryOf(f) !== 'US') continue;
    const state = str(p?.context?.region?.region_code)?.toUpperCase() ?? null;
    const label = formatPlace({ city: name, region: state, isoCountryCode: 'US' });
    if (!label) continue;
    out.push({
      id: str(p?.mapbox_id) ?? str(f.id) ?? label,
      name,
      label,
      kind: 'town',
      state,
      point: pair(f.geometry?.coordinates?.[0], f.geometry?.coordinates?.[1]) ?? pair(p?.coordinates?.longitude, p?.coordinates?.latitude),
      languages: 0,
    });
  }
  return out;
}

/** Rows of the `find_places` database function. */
export function outdoorPlaces(rows: unknown): SearchPlace[] {
  if (!Array.isArray(rows)) return [];
  const out: SearchPlace[] = [];
  for (const row of rows as Record<string, unknown>[]) {
    const name = str(row?.name);
    const id = row?.id == null ? null : str(String(row.id));
    if (!name || !id) continue;
    const state = str(row.state);
    out.push({
      id,
      name,
      label: state ? `${name}, ${state}` : name,
      kind: 'outdoors',
      state,
      point: pair(row.lon, row.lat),
      languages: num(row.languages) ?? 0,
    });
  }
  return out;
}

const STATE_NAMES: Record<string, string> = Object.fromEntries(
  Object.entries(US_STATES).map(([name, code]) => [
    code,
    name.split(' ').map((w) => (w === 'of' ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' '),
  ]),
);

/** A whole state as a place: "New Mexico". An unknown code is its own name. */
export function statePlace(code: string): SearchPlace {
  const abbr = code.trim().toUpperCase();
  const name = STATE_NAMES[abbr] ?? code;
  return { id: `state:${abbr}`, name, label: name, kind: 'state', state: abbr, point: null, languages: 0 };
}

/** True when the typed name matches a place outside the US and none inside it. */
export function foreignMatch(typed: string, json: unknown): boolean {
  const key = exactKey(typed);
  let abroad = false;
  for (const f of features(json)) {
    const name = str(f.properties?.name);
    const country = countryOf(f);
    if (!name || !country || exactKey(name) !== key) continue;
    if (country === 'US') return false;
    abroad = true;
  }
  return abroad;
}

/** Same name and state within five miles: one place, the town's, with the higher language count. */
function collapse(places: SearchPlace[]): SearchPlace[] {
  const twins = (a: SearchPlace, b: SearchPlace) =>
    exactKey(a.name) === exactKey(b.name) &&
    a.state === b.state &&
    a.point !== null &&
    b.point !== null &&
    distanceM(a.point, b.point) <= TWIN_M;
  const beats = (a: SearchPlace, ai: number, b: SearchPlace, bi: number) =>
    (a.kind === 'outdoors') === (b.kind === 'outdoors') ? ai < bi : a.kind !== 'outdoors';
  const out: SearchPlace[] = [];
  places.forEach((p, i) => {
    let languages = p.languages;
    for (let j = 0; j < places.length; j++) {
      const q = places[j]!;
      if (j === i || !twins(p, q)) continue;
      if (beats(q, j, p, i)) return;
      languages = Math.max(languages, q.languages);
    }
    out.push(languages === p.languages ? p : { ...p, languages });
  });
  return out;
}

/** True when the text is the place's own name: "zion" for Zion National Park. */
export const isNamed = (place: SearchPlace, text: string): boolean => exactKey(place.name) === exactKey(text);

/** The first place with each label: two links that read the same can't be told apart. */
function onePerLabel(places: SearchPlace[]): SearchPlace[] {
  const seen = new Set<string>();
  return places.filter((p) => {
    const key = fold(p.label);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The place a search means, the other exact matches, and names that start
 * with the typed text. `places` come in Mapbox's order, towns first. `beside`
 * is where the trail of exactly that name starts: a little-known lake or peak
 * is only taken when it is there.
 */
export function choosePlace(
  typed: string,
  state: string | null,
  places: SearchPlace[],
  near: [number, number] | null,
  beside: [number, number] | null = null,
): { place: SearchPlace | null; also: SearchPlace[]; suggestions: SearchPlace[] } {
  const key = exactKey(typed);
  if (key === '') return { place: null, also: [], suggestions: [] };
  const all = collapse(places);
  const prefix = foldName(typed);
  const exact = all.filter((p) => exactKey(p.name) === key);
  const wanted = state ? state.toUpperCase() : null;
  const inState = wanted ? exact.filter((p) => p.state === wanted) : exact;
  const starts = all.filter((p) => exactKey(p.name) !== key && foldName(p.name).startsWith(prefix));

  if (inState.length === 0) {
    return { place: null, also: [], suggestions: onePerLabel([...exact, ...starts]).slice(0, SUGGESTIONS_MAX) };
  }

  const closestTo = (from: [number, number] | null, withinM: number): SearchPlace | null => {
    const away = (p: SearchPlace) => (from && p.point ? distanceM(from, p.point) : Infinity);
    const closest = inState.reduce((best, p) => (away(p) < away(best) ? p : best));
    return away(closest) <= withinM ? closest : null;
  };
  const known = inState.filter((p) => p.kind === 'outdoors' && p.languages >= KNOWN_LANGUAGES);
  const place =
    closestTo(near, NEAR_M) ??
    (known.length > 0 ? known.reduce((best, p) => (p.languages > best.languages ? p : best)) : null) ??
    inState.find((p) => p.kind !== 'outdoors') ??
    (beside ? closestTo(beside, BESIDE_M) : inState[0]!);
  // The trail of that name is at another lake or peak: none of these is worth a guess.
  if (!place) return { place: null, also: [], suggestions: onePerLabel([...inState, ...starts]).slice(0, SUGGESTIONS_MAX) };

  return {
    place,
    also: onePerLabel([place, ...inState.filter((p) => p !== place)]).slice(1, ALSO_MAX + 1),
    suggestions: onePerLabel(starts).slice(0, SUGGESTIONS_MAX),
  };
}
