import type { Trail } from '@/types/trail';

type Reply = { data: unknown; error: unknown };
type Args = Record<string, unknown>;
const mockRpc = jest.fn<Promise<Reply>, [string, Args]>();
const mockAbortSignal = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (fn: string, args: Args) => {
      const reply = mockRpc(fn, args);
      return Object.assign(reply, {
        abortSignal: (signal: unknown) => {
          mockAbortSignal(fn, signal);
          return reply;
        },
      });
    },
  },
}));
jest.mock('expo-location', () => ({}));

import { searchCatalog } from '@/lib/catalogRemote';
import { runSearch, trailsNear, type SearchOptions, type SearchResult } from '@/lib/trailSearch';

const DENVER: [number, number] = [-104.99, 39.74];
const ok = (data: unknown): Reply => ({ data, error: null });
const bad = (error: unknown): Reply => ({ data: null, error });
const SERVER_ERROR = bad({ code: '57014', message: 'canceling statement due to statement timeout' });
const MISSING = bad({ code: 'PGRST202', message: 'Could not find the function' });
const OFFLINE = bad({ code: '', message: 'TypeError: Network request failed' });

const row = (id: string, over: Args = {}) => ({
  id, name: `Trail ${id}`, region: 'Golden, CO', tag: null, well_known: false, lon: null, lat: null, away_m: 1000, ...over,
});
const town = (name: string, state: string, point = DENVER, country = 'US') => ({
  geometry: { coordinates: point },
  properties: { mapbox_id: `${name}-${state}`, name, context: { region: { region_code: state }, country: { country_code: country } } },
});
const userTrail = (id: string, name: string, source: Trail['source'] = 'user'): Trail => ({
  id, name, region: 'Golden, CO', distance_km: null, elevation_gain_m: null, peak_elevation_m: null,
  path: { type: 'LineString', coordinates: [] }, elevation_profile: [], avg_moving_time_seconds: null,
  created_at: '', updated_at: '', source,
});

/** A call that never answers. */
const HUNG = new Promise<Reply>(() => {});
type Later = Reply | Promise<Reply>;
interface World {
  /** Not on the server yet unless given. */
  mix?: Later;
  known?: Later; rest?: Later; names?: Later | ((args: Args) => Reply); places?: Later | ((args: Args) => Reply); old?: Later;
}
function server({ mix = MISSING, known = ok([]), rest = ok([]), names = ok([]), places = ok([]), old = ok([]) }: World = {}) {
  mockRpc.mockImplementation(async (fn, args) => {
    if (fn === 'trails_near_mix') return mix;
    if (fn === 'trails_by_place') return args.known === true ? known : rest;
    if (fn === 'search_catalog') return old;
    const reply = fn === 'search_trails' ? names : places;
    return typeof reply === 'function' ? reply(args) : reply;
  });
}
const mockFetch = jest.fn();
const mapbox = (...features: unknown[]) => mockFetch.mockResolvedValue({ ok: true, json: async () => ({ features }) });
const mapboxQuery = (call = 0) => new URL(mockFetch.mock.calls[call][0] as string).searchParams;
const calls = (fn: string) => mockRpc.mock.calls.filter(([name]) => name === fn).map(([, args]) => args);
const search = (text: string, options: Partial<SearchOptions> = {}) => runSearch(text, { near: null, trails: [], ...options });
const ids = (list: { id: string }[]) => list.map((t) => t.id);
const everyId = (r: SearchResult) => [...ids(r.yours), ...(r.best ? [r.best.id] : []), ...ids(r.known), ...ids(r.more), ...ids(r.named)];

beforeEach(() => {
  jest.clearAllMocks();
  process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'pk.test';
  globalThis.fetch = mockFetch as unknown as typeof fetch;
  mapbox();
  server();
});

describe('a place', () => {
  it('Denver: well known, then the rest, no trail twice', async () => {
    mapbox(town('Denver', 'CO'), town('Denver', 'PA', [-76.1, 40.2]));
    server({
      known: ok([row('k1', { well_known: true })]),
      rest: ok([row('k1', { well_known: true }), row('m1')]),
      names: ok([row('m1'), row('n1', { name: 'Denver Fork' })]),
    });
    const r = await search('Denver');
    expect(r.status).toBe('ready');
    expect(r.place?.label).toBe('Denver, CO');
    expect(r.also.map((p) => p.label)).toEqual(['Denver, PA']);
    expect([ids(r.known), ids(r.more), ids(r.named)]).toEqual([['k1'], ['m1'], ['n1']]);
    expect(new Set(everyId(r)).size).toBe(everyId(r).length);
    const base = { lon: DENVER[0], lat: DENVER[1], radius_m: 96561, st: null, feature: null, effort: null, shape: null, lim: 50 };
    expect(calls('trails_by_place')).toEqual([{ ...base, known: true }, { ...base, known: null }]);
    expect(r.notes).toEqual([]);
  });

  it('asks Mapbox once, without a country, with a rounded location', async () => {
    await search('Denver', { near: [-104.98765, 39.71234] });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const q = mapboxQuery();
    expect([q.get('q'), q.get('types'), q.get('limit'), q.get('proximity'), q.get('country')]).toEqual(['denver', 'place,locality', '5', '-104.99,39.71', null]);
  });

  it('sends the database exactly its parameters', async () => {
    await search('Denver', { near: DENVER });
    const near = { near_lon: DENVER[0], near_lat: DENVER[1] };
    expect(calls('find_places')).toEqual([{ q: 'denver', ...near, lim: 10 }]);
    expect(calls('search_trails')).toEqual([{ q: 'denver', st: null, ...near, lim: 30 }]);
  });

  it('hikes in CO, CO and easy hikes MT: the whole state', async () => {
    server({ known: ok([row('k', { well_known: true })]) });
    for (const [text, label, st, effort] of [['CO', 'Colorado', 'CO', null], ['hikes in CO', 'Colorado', 'CO', null], ['easy hikes MT', 'Montana', 'MT', 'easier']] as const) {
      mockRpc.mockClear();
      const r = await search(text);
      expect([r.status, r.place?.label, ids(r.known)]).toEqual(['ready', label, ['k']]);
      expect(calls('trails_by_place')[0]).toMatchObject({ st, lon: null, effort });
    }
  });

  it('hikes near LA: asks for Los Angeles, not Louisiana', async () => {
    mapbox(town('Los Angeles', 'CA', [-118.24, 34.05]));
    const r = await search('hikes near LA');
    expect(mapboxQuery().get('q')).toBe('los angeles');
    expect(r.place?.label).toBe('Los Angeles, CA');
  });

  it('Stone Mountain, GA: the trail in that state is best, the town beside it', async () => {
    mapbox(town('Stone Mountain', 'GA', [-84.17, 33.81]));
    server({ names: (args) => ok(args.st === 'GA' ? [row('sm', { name: 'Stone Mountain Trail' })] : []) });
    const r = await search('Stone Mountain, GA');
    expect([r.best?.id, r.place?.label]).toEqual(['sm', 'Stone Mountain, GA']);
  });

  it('stone mountain: the trail first, and the town', async () => {
    mapbox(town('Stone Mountain', 'GA', [-84.17, 33.81]));
    server({ names: ok([row('loop', { name: 'Stone Mountain Loop' }), row('sm', { name: 'Stone Mountain Trail' })]) });
    const r = await search('stone mountain');
    expect(r.best?.id).toBe('sm');
    expect(r.place?.label).toBe('Stone Mountain, GA');
    expect(ids(r.named)).toEqual(['loop']);
  });

  it('a name and a state: names are searched with and without it', async () => {
    mapbox(town('Boulder', 'CO'));
    const [a, b] = [row('a', { name: 'Boulder Creek Path' }), row('b', { name: 'Boulder Loop' })];
    server({ names: (args) => ok(args.st === 'CO' ? [a, b] : [a]) });
    const r = await search('Boulder, CO');
    expect(calls('search_trails').map((a) => [a.q, a.st])).toEqual([['boulder co', null], ['boulder', 'CO']]);
    expect(r.place?.state).toBe('CO');
    expect(ids(r.named)).toEqual(['a', 'b']);
  });

  it('Ames: only trails of that name under it, not ones in a town or with a word that holds it', async () => {
    mapbox(town('Ames', 'IA', [-93.62, 42.03]));
    const names = ok([row('in', { name: 'Elk Trail', region: 'Jamestown, CO' }), row('james', { name: 'James Peak Trail' }), row('ames', { name: 'Old Ames Road' })]);
    server({ rest: ok([row('m')]), names });
    expect(ids((await search('Ames')).named)).toEqual(['ames']);
    // Without the place's trails, every match helps.
    server({ known: SERVER_ERROR, rest: SERVER_ERROR, names });
    expect(ids((await search('Ames')).named)).toEqual(['in', 'james', 'ames']);
  });

  it('Mount Washington: the state is part of the name', async () => {
    server({
      places: ok([{ id: 'Q1', name: 'Mount Washington', state: 'NH', lon: -71.3, lat: 44.27, languages: 40 }]),
      names: (args) => ok(args.st === 'WA' ? [row('si', { name: 'Mount Si' })] : [row('w', { name: 'Mount Washington via Tuckerman Ravine' })]),
    });
    const r = await search('Mount Washington');
    expect([r.place?.id, ids(r.named)]).toEqual(['Q1', ['w']]);
  });

  it('Moab: a far trail of that name is under the place, unless it is well known', async () => {
    mapbox(town('Moab', 'UT', [-109.55, 38.57]));
    const far = { name: 'Moab Trail', lon: -105.9, lat: 39.6 };
    server({ rest: ok([row('m')]), names: ok([row('far', far)]) });
    const r = await search('Moab');
    expect([r.best, ids(r.more), ids(r.named)]).toEqual([null, ['m'], ['far']]);
    server({ rest: ok([row('m')]), names: ok([row('far', { ...far, well_known: true })]) });
    expect((await search('Moab')).best?.id).toBe('far');
    // "Moab Trail" is that trail's whole name.
    server({ rest: ok([row('m')]), names: ok([row('far', far)]) });
    expect((await search('moab trail')).best?.id).toBe('far');
    expect((await search('Moab trails')).best).toBeNull();
    // With nothing to show around the place, it stays the best there is.
    server({ names: ok([row('far', far)]) });
    expect((await search('Moab')).best?.id).toBe('far');
  });

  it('Emerald Lake: the one beside the trail of that name', async () => {
    const lake = (id: string, state: string, lon: number, lat: number) => ({ id, name: 'Emerald Lake', state, lon, lat, languages: 2 });
    server({
      places: ok([lake('ca', 'CA', -119.6, 37.6), lake('co', 'CO', -105.67, 40.31)]),
      names: ok([row('e', { name: 'Emerald Lake', lon: -105.645, lat: 40.312 })]),
    });
    const r = await search('emerald lake');
    expect([r.best?.id, r.place?.id]).toEqual(['e', 'co']);
  });

  it('finds a park typed with its state', async () => {
    server({ places: (args) => ok(args.q === 'zion' ? [{ id: 'Q1', name: 'Zion National Park', state: 'UT', lon: -113, lat: 37.3, languages: 60 }] : []) });
    expect((await search('Zion, Utah')).place?.id).toBe('Q1');
  });

  it('a whole state goes by state, with the towns beside it', async () => {
    mapbox(town('Colorado', 'TX'));
    server({ known: ok([row('k', { away_m: null })]) });
    const r = await search('Colorado');
    expect([r.place?.id, ids(r.also), ids(r.known)]).toEqual(['state:CO', ['Colorado-TX'], ['k']]);
    expect(calls('trails_by_place')[0]).toMatchObject({ st: 'CO', lon: null, lat: null });
    expect(calls('search_trails')).toHaveLength(1);
  });

  it('a picked place skips place lookup', async () => {
    const picked = { id: 'x', name: 'Denver', label: 'Denver, NC', kind: 'town' as const, state: 'NC', point: [-81, 35.5] as [number, number], languages: 0 };
    const r = await search('waterfalls near Denv', { picked });
    expect(r.place).toBe(picked);
    expect(mockFetch).not.toHaveBeenCalled();
    expect(calls('find_places')).toEqual([]);
    expect(calls('trails_by_place')[0]).toMatchObject({ lon: -81, lat: 35.5, feature: 'waterfall' });
  });

  it('In town and the chips change both calls; chips win over typed filters', async () => {
    mapbox(town('Denver', 'CO'));
    const r = await search('easy waterfalls near Denver', { inTown: true, filters: { feature: 'lake' } });
    for (const args of calls('trails_by_place')) expect(args).toMatchObject({ radius_m: 8047, feature: 'lake', effort: 'easier' });
    expect(r.notes).toEqual(['No easier lake trails within 5 miles.']);
  });

  it('nothing near a place says so', async () => {
    mapbox(town('Denver', 'CO'));
    expect((await search('Denver')).notes).toEqual(['No trails in Apex within 60 miles of Denver, CO yet.']);
  });

  it('under 3 letters never asks the database for names', async () => {
    await search('la');
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('blank text asks for nothing', async () => {
    expect((await search('  ')).status).toBe('ready');
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe('a request', () => {
  it('looks up its place, and leaves name matches out', async () => {
    mapbox(town('Denver', 'CO'));
    server({ rest: ok([row('m')]), names: ok([row('n')]) });
    const r = await search('waterfalls within 20 miles of Denver');
    expect(mapboxQuery().get('q')).toBe('denver');
    expect(calls('find_places').map((a) => a.q)).toEqual(['waterfalls within 20 miles of denver', 'denver']);
    expect([ids(r.more), r.named]).toEqual([['m'], []]);
    expect(calls('trails_by_place').map((a) => a.radius_m)).toEqual([32187, 32187]);
  });

  it('shows name matches when its place is not found', async () => {
    server({ names: ok([row('n')]) });
    const r = await search('waterfalls near Nowhereville');
    expect([r.place, ids(r.named), r.status]).toEqual([null, ['n'], 'ready']);
  });

  it('a trail with that exact name wins: Steep Ravine', async () => {
    mapbox(town('Ravine', 'PA'));
    server({ names: ok([row('s', { name: 'Steep Ravine Trail' }), row('o')]) });
    const r = await search('Steep Ravine');
    expect([r.best?.id, r.place, ids(r.named)]).toEqual(['s', null, ['o']]);
    expect(calls('trails_by_place')).toEqual([]);
  });

  it('a trail with that exact name wins: Dog Mountain', async () => {
    mapbox(town('Mountain', 'WI'));
    server({ names: (args) => ok(args.q === 'dog mountain' ? [row('d', { name: 'Dog Mountain Trail' })] : [row('other')]) });
    const r = await search('Dog Mountain');
    expect([r.best?.id, r.place, r.named, r.notes]).toEqual(['d', null, [expect.objectContaining({ id: 'other' })], []]);
  });

  it('dog friendly hikes Denver: Denver, and the note', async () => {
    mapbox(town('Denver', 'CO'));
    server({ rest: ok([row('m')]) });
    const r = await search('dog friendly hikes Denver');
    expect([r.place?.label, ids(r.more)]).toEqual(['Denver, CO', ['m']]);
    expect(r.notes).toEqual(['Apex doesn’t know which trails allow dogs yet.']);
  });

  it('the other notes', async () => {
    mapbox(town('Denver', 'CO'));
    server({ rest: ok([row('m')]) });
    expect((await search('kid friendly shaded parking Denver')).notes).toEqual([
      'Apex doesn’t know which trails suit kids yet.',
      'Apex doesn’t know which trails have shade yet.',
      'Apex doesn’t have parking details yet.',
    ]);
  });
});

describe('a stated distance', () => {
  const FAR = row('far', { well_known: true, tag: 'waterfall', away_m: 31 * 1609 });
  beforeEach(() => mapbox(town('Denver', 'CO')));

  it('a well-known trail outside it is not an answer', async () => {
    server({ known: ok([FAR]) });
    const r = await search('waterfalls within 5 miles of Denver');
    expect([r.status, everyId(r), r.notes]).toEqual(['ready', [], ['No waterfall trails within 5 miles.']]);
    expect(calls('trails_by_place').map((a) => a.radius_m)).toEqual([8047, 8047]);
  });

  it('nothing inside it and the nearest-trails call down: failed', async () => {
    server({ known: ok([FAR]), rest: SERVER_ERROR });
    expect((await search('waterfalls within 5 miles of Denver')).status).toBe('failed');
    expect((await search('waterfalls within 5 miles', { near: DENVER })).status).toBe('failed');
  });
});

describe('names holding request words', () => {
  /** Mapbox answers with the towns whose name starts the query. */
  const towns = (...list: [string, string][]) =>
    mockFetch.mockImplementation(async (url: string) => {
      const q = new URL(url).searchParams.get('q') ?? '';
      const features = list.filter(([name]) => q.startsWith(name.toLowerCase())).map(([name, state]) => town(name, state));
      return { ok: true, json: async () => ({ features }) };
    });

  it('Dog Canyon and Dog Mount: trails holding the typed name come first, look-alikes go', async () => {
    const byName = [row('look', { name: 'Dogwood Canyon' }), row('dc', { name: 'Dog Canyon National Recreation Trail' }), row('dm', { name: 'Dog Mountain Trail' })];
    server({ names: (args) => ok(String(args.q).startsWith('dog') ? byName : [row('other')]) });
    expect(ids((await search('Dog Canyon')).named)).toEqual(['dc', 'other']);
    expect(ids((await search('Dog Mount')).named)).toEqual(['dm', 'other']);
  });

  it('Dog Mountain, WA; Dog Lake, UT; Dog Canyon, CO: never the trail without the dog', async () => {
    const both = (dog: string, other: string) => (args: Args) =>
      ok([row('other', { name: other }), ...(String(args.q).startsWith('dog') ? [row('dog', { name: dog })] : [])]);
    for (const [text, dog, other] of [
      ['Dog Mountain, WA', 'Dog Mountain Trail', 'Mountain Trail'],
      ['Dog Lake, UT', 'Dog Lake Trail', 'Lake Trail'],
      ['Dog Canyon, CO', 'Dog Canyon Trail', 'Canyon Trail'],
    ] as const) {
      mockRpc.mockClear();
      server({ names: both(dog, other) });
      const r = await search(text);
      expect([text, r.best?.id, r.notes.filter((note) => note.includes('dogs'))]).toEqual([text, 'dog', []]);
      const [name, state] = text.split(', ');
      expect(calls('search_trails').map((a) => [a.q, a.st])).toContainEqual([name!.toLowerCase(), state]);
    }
    server({ names: both('Dog Canyon National Recreation Trail', 'Canyon Trail') });
    const r = await search('Dog Canyon, CO');
    expect([r.best, r.named[0]?.id]).toEqual([null, 'dog']);
  });

  it('Mammoth Lakes, CA; Short Hills, NJ; Summit, NJ: the town, unfiltered', async () => {
    towns(['Mammoth Lakes', 'CA'], ['Short Hills', 'NJ'], ['Summit', 'NJ']);
    for (const text of ['Mammoth Lakes, CA', 'Short Hills, NJ', 'Summit, NJ']) {
      mockRpc.mockClear();
      expect((await search(text)).place?.label).toBe(text);
      expect(calls('trails_by_place')[0]).toMatchObject({ feature: null, effort: null, st: null });
      expect(calls('find_places').map((a) => a.q)).toContain(text.split(',')[0]!.toLowerCase());
    }
    expect((await search('waterfalls in Colorado')).place?.id).toBe('state:CO');
  });

  it('hikes near Mammoth Lakes; easy hikes near Twin Falls', async () => {
    towns(['Mammoth', 'WY'], ['Mammoth Lakes', 'CA'], ['Twin Falls', 'ID']);
    expect((await search('hikes near Mammoth Lakes')).place?.label).toBe('Mammoth Lakes, CA');
    expect(calls('trails_by_place')[0]).toMatchObject({ feature: null });
    expect(calls('find_places').map((a) => a.q)).toContain('mammoth lakes');
    mockRpc.mockClear();
    expect((await search('easy hikes near Twin Falls')).place?.label).toBe('Twin Falls, ID');
    expect(calls('trails_by_place')[0]).toMatchObject({ feature: null, effort: 'easier' });
  });

  it('hikes near Denver waterfalls; hikes near lakes', async () => {
    towns(['Denver', 'CO']);
    expect((await search('hikes near Denver waterfalls')).place?.label).toBe('Denver, CO');
    expect(calls('trails_by_place')[0]).toMatchObject({ feature: 'waterfall' });
    mockRpc.mockClear();
    expect((await search('hikes near lakes', { near: DENVER })).nearMe).toBe(true);
    expect(calls('trails_by_place')[0]).toMatchObject({ feature: 'lake' });
  });

  it('Chicago Lakes: the trail stays beside the guessed place', async () => {
    towns(['Chicago', 'IL']);
    server({ rest: ok([row('m')]), names: ok([row('cl', { name: 'Chicago Lakes Trail #52' }), row('look', { name: 'Chicago Basin' })]) });
    const r = await search('Chicago Lakes');
    expect([r.place?.label, ids(r.more), ids(r.named)]).toEqual(['Chicago, IL', ['m'], ['cl']]);
  });
});

describe('near me', () => {
  it('plain: the best close trails, then the best to drive to, from one call', async () => {
    server({ mix: ok([row('c1', { away_m: 3000 }), row('d1', { away_m: 40000, well_known: true }), row('c2', { away_m: 9000 })]) });
    const r = await search('near me', { near: DENVER });
    expect([r.mixed, ids(r.known), ids(r.more)]).toEqual([true, ['c1', 'c2'], ['d1']]);
    expect(calls('trails_near_mix')).toEqual([{ lon: DENVER[0], lat: DENVER[1], each: 20 }]);
    expect(calls('trails_by_place')).toEqual([]);
  });

  it('a filter or a distance uses the ordinary lists', async () => {
    server({ mix: ok([row('c1')]), rest: ok([row('w1')]) });
    for (const over of [{ filters: { feature: 'lake' as const } }, { withinM: 16093 }]) {
      const r = await search('near me', { near: DENVER, ...over });
      expect([r.mixed, ids(r.more)]).toEqual([false, ['w1']]);
    }
    expect(calls('trails_near_mix')).toEqual([]);
  });

  it('the mix is down: the ordinary lists answer', async () => {
    server({ mix: SERVER_ERROR, rest: ok([row('a')]) });
    const r = await search('near me', { near: DENVER });
    expect([r.status, r.mixed, ids(r.more)]).toEqual(['ready', false, ['a']]);
  });

  it('needs a location, and asks nobody', async () => {
    const r = await search('waterfalls near me');
    expect([r.status, r.nearMe]).toEqual(['needs-location', true]);
    expect(mockFetch).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('no match says so, and only trails_by_place is called', async () => {
    const r = await search('waterfalls near me', { near: DENVER });
    expect([r.status, r.notes]).toEqual(['ready', ['No waterfall trails within 60 miles.']]);
    expect(mockFetch).not.toHaveBeenCalled();
    expect(mockRpc.mock.calls.every(([fn]) => fn === 'trails_by_place')).toBe(true);
  });

  it('far from every trail', async () => {
    expect((await search('near me', { near: DENVER })).notes).toEqual(['No trails in Apex within 60 miles of you yet.']);
  });

  it('filler words alone mean near me', async () => {
    server({ rest: ok([row('m')]) });
    const r = await search('hikes', { near: DENVER });
    expect([r.nearMe, ids(r.more)]).toEqual([true, ['m']]);
    expect(calls('search_trails')).toEqual([]);
  });

  it('fails when the server lacks the function', async () => {
    server({ known: MISSING, rest: MISSING });
    expect((await search('near me', { near: DENVER })).status).toBe('failed');
  });

  it('offline', async () => {
    server({ known: OFFLINE, rest: OFFLINE });
    expect((await search('near me', { near: DENVER })).status).toBe('offline');
  });
});

describe('request words alone, which may be a name', () => {
  const lakes = ok([
    row('far', { name: 'Lake Trail', away_m: 9000 }), row('like', { name: 'Lake Trail Loop', away_m: 1 }), row('near', { name: 'Lake Trail', away_m: 50 }),
  ]);

  it('Lake Trail: trails of that name, beside the lakes near the hiker', async () => {
    server({ rest: ok([row('m', { tag: 'lake' })]), names: lakes });
    const r = await search('Lake Trail', { near: DENVER });
    expect(calls('search_trails').map((a) => [a.q, a.st, a.near_lon])).toEqual([['Lake Trail', null, DENVER[0]]]);
    expect([r.status, r.nearMe, r.best?.id, ids(r.more), ids(r.named)]).toEqual(['ready', true, 'near', ['m'], ['far']]);
    expect(calls('trails_by_place')[0]).toMatchObject({ feature: 'lake' });
    expect(calls('find_places')).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('lake: one 500 miles away is not the best match near the hiker', async () => {
    server({ rest: ok([row('m', { tag: 'lake' })]), names: ok([row('iowa', { name: 'Lake Trail', away_m: 900_000 })]) });
    const r = await search('lake', { near: DENVER });
    expect([r.best, ids(r.more), ids(r.named)]).toEqual([null, ['m'], ['iowa']]);
  });

  it('without a location: still needs-location, with the names', async () => {
    server({ names: lakes });
    const r = await search('Lake Trail');
    expect([r.status, r.best?.id, ids(r.named)]).toEqual(['needs-location', 'near', ['far']]);
    expect(calls('trails_by_place')).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('no trail of that name: only what is near', async () => {
    server({ rest: ok([row('m')]), names: ok([row('like', { name: 'Summit Loop' })]) });
    const r = await search('Summit', { near: DENVER });
    expect([r.best, r.named, ids(r.more)]).toEqual([null, [], ['m']]);
  });

  it('filler words and stated areas make no name call', async () => {
    for (const text of ['trails', 'hikes', 'dog friendly hikes', 'waterfalls near me', 'lake within 5 miles']) {
      await search(text, { near: DENVER });
      await search(text);
    }
    expect(calls('search_trails')).toEqual([]);
  });

  it('Dog Lake: the trail, without the note about dogs', async () => {
    server({ rest: ok([row('m')]), names: ok([row('d', { name: 'Dog Lake Trail' })]) });
    const r = await search('Dog Lake', { near: DENVER });
    expect([r.best?.id, ids(r.more), r.notes]).toEqual(['d', ['m'], []]);
  });

  it('the names stay when the area fails, and the area when the names fail', async () => {
    server({ known: SERVER_ERROR, rest: SERVER_ERROR, names: lakes });
    const named = await search('Lake Trail', { near: DENVER });
    expect([named.status, named.best?.id]).toEqual(['ready', 'near']);
    server({ rest: ok([row('m')]), names: SERVER_ERROR });
    const area = await search('Lake Trail', { near: DENVER });
    expect([area.status, ids(area.more)]).toEqual(['ready', ['m']]);
  });
});

describe('distances outside the place’s block', () => {
  const boulder = town('Boulder', 'CO', [-105.27, 40.01]);
  const peak = (over: Args = {}) => row('b', { name: 'Boulder', lon: -105.3, lat: 40, away_m: null, ...over });
  const canyon = (over: Args = {}) => row('n', { name: 'Boulder Canyon', lon: -105.4, lat: 40, away_m: null, ...over });
  it('none without the hiker’s position: it would be from the place', async () => {
    mapbox(boulder);
    server({ rest: ok([row('m', { away_m: 1500 })]), names: ok([peak(), canyon()]) });
    const r = await search('Boulder');
    expect([r.best?.id, r.best?.awayM, r.named.map((t) => t.awayM), r.more[0]?.awayM]).toEqual(['b', null, [null], 1500]);
  });
  it('from the hiker when known, for a town and for a state', async () => {
    mapbox(boulder);
    server({ rest: ok([row('m')]), names: ok([peak({ away_m: 40_000 }), canyon({ away_m: 41_000 })]) });
    const r = await search('Boulder', { near: DENVER });
    expect([r.best?.awayM, r.named[0]?.awayM]).toEqual([40_000, 41_000]);
    server({ rest: ok([row('m', { away_m: null })]), names: ok([row('c', { name: 'Colorado Trail', away_m: 9000 })]) });
    expect((await search('Colorado Trail', { near: DENVER })).best?.awayM).toBe(9000);
  });
  it('a little-known trail far from the place is still not the best match, however near the hiker', async () => {
    mapbox(boulder);
    server({ rest: ok([row('m')]), names: ok([peak({ lon: -80, away_m: 10 })]) });
    const r = await search('Boulder', { near: [-80, 40] });
    expect([r.best, ids(r.named), r.named[0]?.awayM]).toEqual([null, ['b'], 10]);
  });
});

describe('a town whose name holds a request word', () => {
  it('Twin Lakes: asks Mapbox for both, and the whole name wins', async () => {
    mockFetch.mockImplementation(async (url: string) => {
      const q = new URL(url).searchParams.get('q');
      const features = q === 'twin lakes' ? [town('Twin Lakes', 'CO')] : [town('Twin', 'WA')];
      return { ok: true, json: async () => ({ features }) };
    });
    const r = await search('Twin Lakes');
    expect(mockFetch.mock.calls.map((_, i) => mapboxQuery(i).get('q'))).toEqual(['twin lakes', 'twin']);
    expect(r.place?.label).toBe('Twin Lakes, CO');
    expect(calls('trails_by_place')[0]).toMatchObject({ feature: null });
  });

  it('a town in both answers is listed once', async () => {
    const nowhere = { ...town('Denver', 'CO'), geometry: null };
    mapbox(nowhere, town('Denver', 'PA'));
    const r = await search('waterfalls Denver');
    expect([r.place?.id, ids(r.also)]).toEqual(['Denver-CO', ['Denver-PA']]);
  });

  it('a stated place makes one call', async () => {
    await search('waterfalls near Denver');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('a place abroad is still recognised', async () => {
    mapbox(town('Banff', 'AB', [-115.5, 51.2], 'CA'));
    expect((await search('easy Banff hikes')).notes).toEqual(['Apex covers US trails for now.']);
  });
});

describe('near me, offline', () => {
  const savedAt = (id: string, lat: number, source: Trail['source'] = 'catalog'): Trail => ({
    ...userTrail(id, `Trail ${id}`, source), trailhead: [DENVER[0], lat],
  });
  const trails = [savedAt('b', 40), savedAt('far', 45), savedAt('a', 39.75), savedAt('mine', 39.75, 'user'), userTrail('nowhere', 'No point', 'catalog')];
  beforeEach(() => server({ known: OFFLINE, rest: OFFLINE, names: OFFLINE }));

  it('shows saved trails nearby, nearest first', async () => {
    const r = await search('hikes near me', { near: DENVER, trails });
    expect([r.status, ids(r.named)]).toEqual(['offline', ['a', 'b']]);
    expect(r.named[0]?.awayM).toBeGreaterThan(0);
  });
  it('keeps to a stated distance', async () => {
    expect(ids((await search('hikes within 5 miles', { near: DENVER, trails })).named)).toEqual(['a']);
  });
  it('Lake Trail: saved trails of that name first, with or without a location', async () => {
    const lake: Trail = { ...savedAt('lake', 45), name: 'Lake Trail' };
    const there = await search('Lake Trail', { near: DENVER, trails: [...trails, lake] });
    expect([there.status, ids(there.named)]).toEqual(['offline', ['lake', 'a', 'b']]);
    const unknown = await search('Lake Trail', { trails: [...trails, lake] });
    expect([unknown.status, ids(unknown.named)]).toEqual(['offline', ['lake']]);
  });
  it('shows none with a filter: saved trails do not say', async () => {
    expect((await search('waterfalls near me', { near: DENVER, trails })).named).toEqual([]);
    expect((await search('near me', { near: DENVER, trails, filters: { feature: 'lake' } })).named).toEqual([]);
  });
});

describe('outside the US', () => {
  it('Banff: named matches and the note', async () => {
    mapbox(town('Banff', 'AB', [-115.5, 51.2], 'CA'));
    server({ names: ok([row('n')]) });
    const r = await search('Banff');
    expect([r.place, ids(r.named), r.notes]).toEqual([null, ['n'], ['Apex covers US trails for now.']]);
  });
});

describe('when something fails', () => {
  it('Mapbox down: names still show', async () => {
    mockFetch.mockRejectedValue(new TypeError('Network request failed'));
    server({ names: ok([row('n')]) });
    const r = await search('Denver');
    expect([r.status, ids(r.named)]).toEqual(['ready', ['n']]);
  });

  it('Mapbox down and no names: failed, not "nothing found"', async () => {
    mockFetch.mockResolvedValue({ ok: false, json: async () => ({}) });
    expect((await search('Denver')).status).toBe('failed');
  });

  it('functions not there yet: the old search, untagged', async () => {
    mapbox(town('Denver', 'CO'));
    server({ known: MISSING, rest: MISSING, names: MISSING, places: MISSING, old: ok([{ id: 'c', name: 'Old', region: 'Golden, CO', distance_km: 4, elevation_gain_m: 9, away_m: 12 }]) });
    const r = await search('Denver');
    expect(r.status).toBe('ready');
    expect(r.place?.label).toBe('Denver, CO');
    expect([r.known, r.more, r.notes]).toEqual([[], [], []]);
    expect(r.named).toEqual([{ id: 'c', name: 'Old', region: 'Golden, CO', tag: null, wellKnown: false, point: null, awayM: 12 }]);
    expect(calls('search_catalog')).toEqual([{ q: 'denver', near_lon: null, near_lat: null, lim: 30 }]);
  });

  it('another database error: failed', async () => {
    mapbox(town('Denver', 'CO'));
    server({ known: SERVER_ERROR, rest: SERVER_ERROR, names: SERVER_ERROR, places: SERVER_ERROR });
    expect((await search('Denver')).status).toBe('failed');
  });

  it('no connection: offline, with trails saved on the phone', async () => {
    mockFetch.mockRejectedValue(new TypeError('Network request failed'));
    server({ known: OFFLINE, rest: OFFLINE, names: OFFLINE, places: OFFLINE });
    const r = await search('golden', { trails: [userTrail('mine', 'Golden Gate'), userTrail('saved', 'Golden Loop', 'catalog')] });
    expect([r.status, ids(r.yours), ids(r.named)]).toEqual(['offline', ['mine'], ['saved']]);
  });

  it('trails_by_place down: the names stay, with no "none here" note', async () => {
    mapbox(town('Denver', 'CO'));
    server({ known: SERVER_ERROR, rest: SERVER_ERROR, names: ok([row('n')]) });
    for (const text of ['Denver', 'waterfalls near Denver']) {
      const r = await search(text);
      expect([r.status, ids(r.named), r.notes]).toEqual(['ready', ['n'], []]);
    }
  });

  it('one of its two calls down: the other stays', async () => {
    mapbox(town('Denver', 'CO'));
    server({ known: SERVER_ERROR, rest: ok([row('m')]) });
    const r = await search('Denver');
    expect([r.status, ids(r.more)]).toEqual(['ready', ['m']]);
  });

  it('a request with an empty area is an answer even if names failed', async () => {
    mapbox(town('Denver', 'CO'));
    server({ names: SERVER_ERROR });
    const r = await search('waterfalls near Denver');
    expect([r.status, r.notes]).toEqual(['ready', ['No waterfall trails within 60 miles.']]);
  });

  it('bad rows are skipped', async () => {
    mapbox(town('Denver', 'CO'));
    server({ known: ok([null, { id: 3 }]), rest: ok('nonsense'), names: ok([{ name: 'x' }, row('n', { name: 'Denver Fork' })]), places: ok([null]) });
    const r = await search('Denver');
    expect([r.status, ids(r.named)]).toEqual(['ready', ['n']]);
  });

  it('functions not there yet, and the old search fails too: failed', async () => {
    server({ known: MISSING, rest: MISSING, names: MISSING, places: MISSING, old: SERVER_ERROR });
    expect((await search('Denver')).status).toBe('failed');
    expect(await searchCatalog('Denver', null)).toEqual([]);
  });

  it('a stalled Mapbox gives up after 3 seconds; names still show', async () => {
    jest.useFakeTimers();
    try {
      mockFetch.mockReturnValue(new Promise(() => {}));
      server({ names: ok([row('n')]) });
      const pending = search('Denver');
      await jest.advanceTimersByTimeAsync(2900);
      expect(mockFetch.mock.calls[0][1].signal.aborted).toBe(false);
      await jest.advanceTimersByTimeAsync(200);
      const r = await pending;
      expect([r.status, ids(r.named)]).toEqual(['ready', ['n']]);
      expect(mockFetch.mock.calls[0][1].signal.aborted).toBe(true);
      mapbox(town('Denver', 'CO'));
      await search('Denver');
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it('offline while Mapbox stalls: offline, with saved trails', async () => {
    jest.useFakeTimers();
    try {
      mockFetch.mockReturnValue(new Promise(() => {}));
      server({ known: OFFLINE, rest: OFFLINE, names: OFFLINE, places: OFFLINE });
      const pending = search('golden', { trails: [userTrail('saved', 'Golden Loop', 'catalog')] });
      await jest.advanceTimersByTimeAsync(3100);
      const r = await pending;
      expect([r.status, ids(r.named)]).toEqual(['offline', ['saved']]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('every database call gets the signal; aborting during one rejects', async () => {
    mapbox(town('Denver', 'CO'));
    await search('Denver', { signal: new AbortController().signal });
    expect(mockAbortSignal.mock.calls.map(([fn]) => fn).sort()).toEqual(['find_places', 'search_trails', 'trails_by_place', 'trails_by_place']);

    const during = new AbortController();
    server({
      names: () => {
        during.abort();
        return bad({ code: '', message: 'AbortError: The user aborted a request.' });
      },
    });
    await expect(search('Denver', { signal: during.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });

  describe('a connection that hangs', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());
    const saved = [userTrail('saved', 'Golden Loop', 'catalog'), { ...userTrail('other', 'Elk Trail', 'catalog'), region: 'Moab, UT' }];
    const signalsOf = (fn: string) => mockAbortSignal.mock.calls.filter(([name]) => name === fn).map(([, given]) => given as AbortSignal);
    const stopped = (fn: string) => signalsOf(fn).length > 0 && signalsOf(fn).every((signal) => signal.aborted);
    const left = async (pending: Promise<SearchResult>) => {
      expect(jest.getTimerCount()).toBe(0);
      return pending;
    };

    it('search_trails: 8 seconds, then a failure with the saved trails that match', async () => {
      server({ names: HUNG });
      const pending = search('golden', { trails: saved });
      await jest.advanceTimersByTimeAsync(7900);
      expect(stopped('search_trails')).toBe(false);
      await jest.advanceTimersByTimeAsync(200);
      expect(stopped('search_trails')).toBe(true);
      const r = await left(pending);
      expect([r.status, r.areaDown, ids(r.named)]).toEqual(['failed', false, ['saved']]);
    });

    it('the search from before migration 050 too', async () => {
      server({ names: MISSING, places: MISSING, old: HUNG });
      const pending = search('golden', { trails: saved });
      await jest.advanceTimersByTimeAsync(8100);
      expect(stopped('search_catalog')).toBe(true);
      const r = await left(pending);
      expect([r.status, ids(r.named)]).toEqual(['failed', ['saved']]);
    });

    it('trails_by_place: the place is there, its trails are down, saved ones show', async () => {
      mapbox(town('Golden', 'CO'));
      server({ known: HUNG, rest: HUNG });
      const pending = search('golden', { trails: saved });
      await jest.advanceTimersByTimeAsync(8100);
      expect(stopped('trails_by_place')).toBe(true);
      const r = await left(pending);
      expect([r.status, r.place?.label, r.areaDown, ids(r.named), r.notes]).toEqual(['failed', 'Golden, CO', true, ['saved'], []]);
    });

    it('near me: down, with the saved trails nearby', async () => {
      server({ known: HUNG, rest: HUNG });
      const near: Trail = { ...userTrail('close', 'Elk Trail', 'catalog'), path: { type: 'LineString', coordinates: [DENVER] } as Trail['path'] };
      const pending = search('hikes near me', { near: DENVER, trails: [near] });
      await jest.advanceTimersByTimeAsync(8100);
      const r = await left(pending);
      expect([r.status, r.nearMe, r.areaDown, ids(r.named)]).toEqual(['failed', true, true, ['close']]);
    });

    it('find_places: the rest of the search still shows', async () => {
      mapbox(town('Denver', 'CO'));
      server({ places: HUNG, known: ok([row('k', { well_known: true })]), names: ok([row('n', { name: 'Denver Fork' })]) });
      const pending = search('Denver');
      await jest.advanceTimersByTimeAsync(8100);
      const r = await left(pending);
      expect([r.status, r.place?.label, ids(r.known), ids(r.named)]).toEqual(['ready', 'Denver, CO', ['k'], ['n']]);
    });

    it('a search the hiker leaves is stopped, not failed', async () => {
      mapbox(town('Golden', 'CO'));
      server({ names: HUNG });
      const leave = new AbortController();
      const pending = search('golden', { signal: leave.signal });
      const rejects = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
      await jest.advanceTimersByTimeAsync(100);
      expect(stopped('search_trails')).toBe(false);
      leave.abort();
      await rejects;
      expect(stopped('search_trails')).toBe(true);
      expect(jest.getTimerCount()).toBe(0);
    });
  });

  it('a server error shows matching saved trails too', async () => {
    server({ names: SERVER_ERROR });
    const r = await search('golden', { trails: [userTrail('saved', 'Golden Loop', 'catalog')] });
    expect([r.status, ids(r.named)]).toEqual(['failed', ['saved']]);
  });

  it('a filter where nothing is scored yet: not loaded, never "none here"', async () => {
    mapbox(town('Denver', 'CO'));
    const unscored = bad({ code: '55000', message: 'trails here are not scored yet' });
    server({ known: unscored, rest: unscored });
    const r = await search('waterfalls near Denver');
    expect([r.status, r.areaDown, r.notes]).toEqual(['failed', true, []]);
  });

  it('an aborted search rejects', async () => {
    const before = new AbortController();
    before.abort();
    await expect(search('Denver', { signal: before.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(mockRpc).not.toHaveBeenCalled();

    const during = new AbortController();
    mockFetch.mockImplementation(async () => {
      during.abort();
      throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
    });
    await expect(search('Denver', { signal: during.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('yours', () => {
  it('trails you or people you follow added are in yours and nowhere else', async () => {
    mapbox(town('Golden', 'CO'));
    server({ known: ok([row('mine')]), rest: ok([row('mine'), row('m')]), names: ok([row('mine')]) });
    const r = await search('Golden', { trails: [userTrail('mine', 'Ridge'), userTrail('cat', 'Golden Cat', 'catalog')] });
    expect([ids(r.yours), everyId(r)]).toEqual([['mine'], ['mine', 'm']]);
  });
});

describe('trailsNear', () => {
  it('gives well-known trails near a point', async () => {
    server({ known: ok(Array.from({ length: 12 }, (_, i) => row(`k${i}`, { well_known: true }))) });
    const near = await trailsNear(DENVER, { known: true, limit: 8 });
    expect([near.hits.length, near.state]).toEqual([8, 'ok']);
    expect(calls('trails_by_place')[0]).toMatchObject({ lon: DENVER[0], lat: DENVER[1], known: true });
  });
  it('tells a failure from no trails', async () => {
    server({ known: SERVER_ERROR, rest: MISSING });
    expect(await trailsNear(DENVER)).toEqual({ hits: [], state: 'missing' });
    expect(await trailsNear(DENVER, { known: true })).toEqual({ hits: [], state: 'failed' });
    server();
    expect(await trailsNear(DENVER)).toEqual({ hits: [], state: 'ok' });
  });
});

describe('what the text asked for', () => {
  it('is empty when the words were a name, and leaves chips out', async () => {
    mapbox(town('Denver', 'CO'));
    expect((await search('waterfalls near Denver', { filters: { feature: 'summit' } })).asked).toEqual({ feature: 'waterfall' });
    mapbox(town('Short Hills', 'NJ'));
    expect((await search('Short Hills')).asked).toEqual({});
    expect((await search('waterfalls near me', { near: DENVER })).asked).toEqual({ feature: 'waterfall' });
    expect((await search('waterfalls near me')).asked).toEqual({ feature: 'waterfall' });
  });
});

describe('an area that didn’t load', () => {
  const down = async (reply: Reply) => {
    mapbox(town('Denver', 'CO'));
    server({ known: reply, rest: reply, names: ok([row('n1', { name: 'Denver Fork' })]) });
    return search('Denver');
  };
  it('is told apart from an empty one, also when the function is missing', async () => {
    for (const reply of [SERVER_ERROR, MISSING]) {
      const r = await down(reply);
      expect([r.status, r.areaDown, ids(r.named)]).toEqual(['ready', true, ['n1']]);
    }
    expect((await down(ok([]))).areaDown).toBe(false);
    server({ known: SERVER_ERROR, rest: SERVER_ERROR });
    expect((await search('waterfalls near me', { near: DENVER })).areaDown).toBe(true);
  });
});

describe('length, climb and time (055)', () => {
  function sized(findTrails: Reply) {
    mockRpc.mockImplementation(async (fn, args) => {
      if (fn === 'find_trails') return findTrails;
      if (fn === 'trails_by_place') return ok(args.known === true ? [] : [row('t1', { lon: -105, lat: 39.7 })]);
      return ok([]);
    });
  }

  it('asks find_trails for the size and says what it shows', async () => {
    mapbox(town('Denver', 'CO'));
    sized(ok([row('s1', { lon: -105.1, lat: 39.7, hike_km: 6.2, gain_m: 120, minutes: 86 })]));
    const r = await search('easy hikes under 5 miles near Denver');
    const args = calls('find_trails');
    expect(args.length).toBeGreaterThan(0);
    expect(args[0]).toMatchObject({ effort: 'easier', max_km: 8.047, min_km: null, sort: null });
    expect(calls('trails_by_place')).toHaveLength(0);
    expect(everyId(r)).toContain('s1');
    expect(r.notes).toContain('Under 5 mi. Lengths and times are estimates.');
  });

  it('before 055: the area without the size, and says so', async () => {
    mapbox(town('Denver', 'CO'));
    sized(MISSING);
    const r = await search('moderate hikes under 3 hours near Denver');
    expect(calls('trails_by_place')[0]).toMatchObject({ effort: null });
    expect(everyId(r)).toContain('t1');
    expect(r.notes.some((note) => note.startsWith('Filtering by length, climb and time comes with the next Apex update'))).toBe(true);
  });

  it('a search without a size never calls find_trails', async () => {
    mapbox(town('Denver', 'CO'));
    sized(ok([]));
    await search('easy hikes near Denver');
    expect(calls('find_trails')).toHaveLength(0);
  });
});
