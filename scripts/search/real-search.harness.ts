/**
 * Runs the app's own trail search (`runSearch`, `trailsNear`) against the local
 * test database instead of mocks, and prints what a hiker would see. Not part
 * of `npm test`. No network: towns come from fixtures/mapboxTowns.ts.
 *
 *   PGHOST=<socket dir> PGPORT=54329 PGUSER=postgres PSQL=<psql> \
 *     npx jest --ci --runInBand --testMatch '<rootDir>/scripts/search/*.harness.ts'
 *
 * Needs the database of local_db.sql with trails, migration 050 and the place
 * data loaded. ONLY="denver|lake" runs the searches that match. OUT=<file>
 * also saves the output there.
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

import { mapboxAnswer } from './fixtures/mapboxTowns';

type Args = Record<string, string | number | boolean | null>;
type Reply = { data: unknown; error: { code: string; message: string } | null };
interface Call { fn: string; args: Args; ms: number; rows: number; error: string | null }

const mockCalls: Call[] = [];
const unknownTowns = new Set<string>();

/** What each parameter is in the database, as the API reads it from the function. */
const TYPES: Record<string, string> = {
  q: 'text', st: 'text', feature: 'text', effort: 'text', shape: 'text', known: 'boolean',
  lim: 'integer', radius_m: 'integer',
  lon: 'double precision', lat: 'double precision', near_lon: 'double precision', near_lat: 'double precision',
};

/** One call as the signed-out role, with the rows as JSON, like the API's answer. */
function mockAsk(fn: string, args: Args): Promise<Reply> {
  const keys = Object.keys(args);
  const vars = keys.flatMap((key) => (args[key] === null ? [] : ['-v', `a_${key}=${String(args[key])}`]));
  const list = keys.map((key) => `${key} => ${args[key] === null ? 'null' : `:'a_${key}'`}::${TYPES[key] ?? 'unknown'}`).join(', ');
  const sql = [
    '\\set VERBOSITY verbose',
    "set statement_timeout = '3s';", // the API's limit for signed-out calls
    'set role anon;',
    // A new connection loads PostGIS and the functions; the API's are already open.
    "select count(*) from public.find_places('zzz') \\g /dev/null",
    "select count(*) from public.search_trails('zzz') \\g /dev/null",
    "select count(*) from public.trails_by_place(0, 0, 1) \\g /dev/null",
    '\\timing on',
    `select coalesce(json_agg(r), '[]') from public.${fn}(${list}) r;`,
  ].join('\n');
  return new Promise((resolve, reject) => {
    const psql = spawn(process.env.PSQL ?? 'psql', ['-X', '-q', '-At', '-d', 'apex', '-v', 'ON_ERROR_STOP=1', ...vars]);
    let out = '';
    let err = '';
    psql.stdout.setEncoding('utf8').on('data', (text: string) => (out += text));
    psql.stderr.setEncoding('utf8').on('data', (text: string) => (err += text));
    psql.on('error', reject);
    psql.on('close', (code) => {
      const ms = Number(/^Time: ([\d.]+) ms/m.exec(out)?.[1] ?? NaN);
      const state = /ERROR: {2}(\w{5}): (.*)/.exec(err);
      if (code !== 0 && !state) {
        reject(new Error(`psql failed: ${err}`));
        return;
      }
      const data = state ? null : (JSON.parse(out.slice(0, out.lastIndexOf('\nTime: '))) as unknown[]);
      mockCalls.push({ fn, args, ms, rows: data?.length ?? 0, error: state ? `${state[1]} ${state[2]}` : null });
      resolve(state ? { data: null, error: { code: state[1] === '42883' ? 'PGRST202' : state[1]!, message: state[2]! } } : { data, error: null });
    });
    psql.stdin.end(sql);
  });
}

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (fn: string, args: Args) => {
      const reply = mockAsk(fn, args);
      return Object.assign(reply, { abortSignal: () => reply });
    },
  },
}));
jest.mock('expo-location', () => ({}));

import { CATALOG_TRAILS } from '@/lib/catalog';
import { describeResult } from '@/lib/searchLabels';
import { runSearch, trailsNear, type SearchResult } from '@/lib/trailSearch';
import { awayLabel, type TrailHit } from '@/lib/trailSearchRules';

type Point = [number, number];
const DENVER: Point = [-104.9903, 39.7392];
const TWIN_FALLS: Point = [-114.4609, 42.563];
const OCEAN: Point = [-40, 35];
const ATLANTA: Point = [-84.388, 33.749];

const names = (hits: TrailHit[]) => hits.map((hit) => hit.name);
const knows = (r: SearchResult, ...wanted: string[]) => wanted.every((name) => names(r.known).includes(name));
/**
 * The spec's check list, and what each row must show. Two rows ask for more than
 * the screen shows: Twin Falls (Seattle) and Bear Peak (Denver) are well known
 * but rank below the ten on screen. search_checklist.sql checks them among 50.
 */
const SPEC: Record<string, (r: SearchResult) => boolean> = {
  Denver: (r) => r.place?.label === 'Denver, CO' && knows(r, 'Mount Morrison Trail') && [r.best, ...r.known, ...r.more].every((hit) => !hit?.region.endsWith('IA')),
  'Boulder, CO': (r) => r.place?.label === 'Boulder, CO' && r.best === null && r.known[0]?.region === 'Boulder, CO',
  Atlanta: (r) => r.place?.label === 'Atlanta, GA' && knows(r, 'Stone Mountain Trail', 'Kennesaw Mountain Trail'),
  'Atlanta trails': (r) => r.place?.label === 'Atlanta, GA' && knows(r, 'Stone Mountain Trail', 'Kennesaw Mountain Trail'),
  Seattle: (r) => knows(r, 'Mount Si'),
  Dahlonega: (r) => knows(r, 'Blood Mountain', 'Yonah Mountain Trail'),
  Anchorage: (r) => r.known.length >= 3,
  Ames: (r) => r.more.length > 0 && !knows(r, 'Vet Med Trail') && !knows(r, 'University Boulevard Trail'),
  Zion: (r) => r.place?.state === 'UT' && knows(r, 'Angels Landing'),
  'stone mountain': (r) => r.best?.name === 'Stone Mountain Trail',
  'Twin Falls': (r) => r.place?.label === 'Twin Falls, ID' && [r.best, ...r.named].some((hit) => hit?.name === 'Twin Falls Trail'),
  'waterfalls near me': (r) => r.status === 'needs-location',
  'easy hikes near Atlanta': (r) => r.place?.label === 'Atlanta, GA' && r.asked.effort === 'easier' && r.known.length > 0,
  'dog friendly hikes Denver': (r) => r.place?.label === 'Denver, CO' && r.known.length > 0 && r.notes.length === 1,
  // Not in the spec: graded a climb, so only ever by name.
  'Longs Peak': (r) => r.best?.name === 'Longs Peak Trail' && !r.best.wellKnown,
  // Needs ropes: never well known, still found by name and nearby.
  'The Subway': (r) => {
    const found = [r.best, ...r.known, ...r.more, ...r.named].filter((hit) => hit?.name.startsWith('The Subway'));
    return found.length === 3 && found.every((hit) => !hit?.wellKnown);
  },
  'mt si': (r) => r.best?.name === 'Mount Si' && r.place?.label === 'Mount Si, WA',
  'mt daniel': (r) => r.best?.name === 'Mt. Daniel',
  'mount daniel': (r) => r.best?.name === 'Mt. Daniel',
  'Colorado Trail': (r) => r.place?.kind === 'state' && describeResult('Colorado Trail', r).namedFirst.length === 10,
  'Colorado trails': (r) => r.place?.kind === 'state' && describeResult('Colorado trails', r).namedFirst.length === 0,
  // Codes in capitals are states, except LA and "near me".
  CO: (r) => r.place?.label === 'Colorado' && r.known.length > 0,
  'hikes in OR': (r) => r.place?.label === 'Oregon' && r.known.length > 0,
  'trails near ME': (r) => r.place?.label === 'Maine',
  'easy hikes MT': (r) => r.place?.label === 'Montana' && r.asked.effort === 'easier',
  'waterfalls in CO': (r) => r.place?.label === 'Colorado' && r.known.length > 0,
  'hikes near LA': (r) => r.place?.label === 'Los Angeles, CA',
  'Baton Rouge, LA': (r) => r.place?.label === 'Baton Rouge, LA',
  'HIKES NEAR ME': (r) => r.status === 'needs-location',
  'EASY HIKES IN DENVER': (r) => r.place?.label === 'Denver, CO' && r.asked.effort === 'easier' && r.known.length > 0,
};
const MORE = [
  'waterfalls in Zion', 'hikes near Boulder', 'easy trails near Seattle', 'Mount Si', 'Bear Peak', 'angels landing',
  'trail', 'creek trail', 'lake', 'hikes in co', 'colorado', 'denver co', 'dnever', 'Portland', 'Ames trails', 'lake trail',
  'a very long search about waterfalls and lakes near Denver Colo', '🏔️🥾🌲', `"Denver" 100% O'Malley \\ peak_`, "O'Malley Peak", '100%', '\\', "'; drop table trails; --",
];
/** Other ordinary things a hiker types. */
const ORDINARY = [
  'Boulder', 'Phoenix', 'Salt Lake City', 'Asheville', 'Helena, MT', 'helena mt', 'hikes in MT', 'mt', 'mt. washington', 'mt mitchell', 'evergreen mtn', 'mahogany mountain trail', 'stone mtn', 'mt morrison', 'mt hood', 'Coastal to Ship', 'waterfall hikes near Atlanta', 'lake trails near Seattle', 'Denv', 'boul', 'Moab', 'Moab Trail', 'Phoenix Trail', 'Morrison', 'Georgia', 'Mount Washington', 'mount morrison colorado', 'Arizona Trail',
  'appalachian trail', 'rocky mountain national park', 'Yosemite', 'kennesaw mountain', 'blood mountain', 'emerald lake', 'bierstadt',
  "st mary's glacier", 'hanging lake', 'biestadt lake trail', 'waterfalls', 'summits near Denver', 'lakes near Seattle',
  'within 20 miles of Boulder', 'loop trails near Denver', 'hard hikes near Boulder', 'waterfalls in Colorado', 'waterfalls near Ames',
  'lakes near Twin Falls', 'easy hikes near Boulder, CO', 'kid friendly waterfall hikes near Atlanta', 'omalley peak', 'bear peak trail boulder',
];
/** Where the answer depends on the hiker. */
const FROM_DENVER = ['Denver', 'Bear Peak', 'Portland', 'Twin Falls', 'Zion', 'stone mountain', 'waterfalls near me', 'trail', 'lake', 'creek trail', 'lake trail', 'near me', 'Longs Peak', 'mt si', 'Moab Trail', 'Colorado Trail', 'easier hikes near me', 'summits near me'];
const EXTRA: [string, Point][] = [
  ['near me', TWIN_FALLS], ['waterfalls near me', TWIN_FALLS], ['near me', OCEAN], ['waterfalls near me', OCEAN],
  ['stone mountain', ATLANTA], ['near me', ATLANTA],
];

const lines: string[] = [];
const say = (line = '') => lines.push(line);
const row = (hit: TrailHit) =>
  [hit.name, hit.region, awayLabel(hit.awayM), hit.tag, hit.wellKnown ? '*' : null].filter(Boolean).join(' · ');

/** The screen, top to bottom, by the rules of components/search/ResultSections.tsx. */
function show(text: string, result: SearchResult) {
  const view = describeResult(text, result);
  const section = (title: string | null, hits: TrailHit[]) => {
    if (hits.length === 0) return;
    say(`  ${title ?? '(list)'} [${hits.length}]`);
    hits.forEach((hit) => say(`    ${row(hit)}`));
  };
  view.notes.forEach((note) => say(`  note: ${note}`));
  section('Best match', result.best ? [result.best] : []);
  if (!result.place) result.suggestions.forEach((place) => say(`  tap: ${place.label} (${place.kind})`));
  section(view.namedFirstTitle, view.namedFirst);
  if (view.heading) {
    say(`  # ${view.heading}${result.place ? ` (${result.place.kind})` : ''}`);
    if (result.also.length > 0) say(`    Also: ${result.also.map((place) => `${place.label} (${place.kind})`).join(' · ')}`);
  }
  view.emptyNotes.forEach((note) => say(`  empty: ${note}`));
  if (view.heading) {
    section(view.knownTitle, result.known);
    section(view.moreTitle, result.more);
  }
  if (result.status === 'needs-location') say('  [asks for location] (Near me)');
  if (view.failure) say(`  FAILURE: ${view.failure}`);
  section(view.namedTitle, view.named);
  if (view.nothing) say(`  nothing: ${view.nothing}`);
}

/** What should never happen, whatever was typed. */
function check(result: SearchResult) {
  const hits = [...(result.best ? [result.best] : []), ...result.known, ...result.more, ...result.named];
  expect(new Set(hits.map((hit) => hit.id)).size).toBe(hits.length);
  for (const list of [[...(result.place ? [result.place] : []), ...result.also], result.suggestions]) {
    const labels = list.map((place) => place.label);
    expect(new Set(labels).size).toBe(labels.length);
  }
  expect(['ready', 'needs-location']).toContain(result.status);
  expect(result.known.every((hit) => hit.wellKnown)).toBe(true);
}

const only = new RegExp(process.env.ONLY ?? '', 'i');
const wanted = (text: string) => only.test(text);

async function run(text: string, near: Point | null, where: string) {
  const start = performance.now();
  const before = mockCalls.length;
  const result = await runSearch(text, { near, trails: CATALOG_TRAILS });
  say(`\n"${text}" ${where} [${Math.round(performance.now() - start)} ms, ${mockCalls.length - before} calls, ${result.status}]`);
  show(text, result);
  check(result);
  return result;
}

beforeAll(() => {
  // A socket folder, so this can't reach a server elsewhere.
  if (!process.env.PGHOST?.startsWith('/')) throw new Error("Set PGHOST to the local database's socket folder.");
  process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'not-a-token';
  globalThis.fetch = (async (input: string) => {
    const url = new URL(input);
    if (url.hostname !== 'api.mapbox.com') throw new Error(`No network here: ${url.hostname}`);
    const q = url.searchParams.get('q') ?? '';
    const answer = mapboxAnswer(q);
    if (!answer) unknownTowns.add(q);
    return { ok: true, json: async () => answer ?? { type: 'FeatureCollection', features: [] } };
  }) as unknown as typeof fetch;
});

afterAll(() => {
  say(`\nSent to Mapbox without a fixture (answered with nothing): ${[...unknownTowns].map((q) => JSON.stringify(q)).join(', ') || 'none'}`);
  const errors = mockCalls.filter((call) => call.error);
  say(`\n${mockCalls.length} database calls, ${errors.length} failed`);
  errors.forEach((call) => say(`  ${call.fn} ${JSON.stringify(call.args)}: ${call.error}`));
  say('Slowest:');
  [...mockCalls].sort((a, b) => b.ms - a.ms).slice(0, 15).forEach(({ fn, args, ms, rows }) => {
    const given = Object.fromEntries(Object.entries(args).filter(([, value]) => value !== null));
    say(`  ${ms.toFixed(0)} ms  ${fn}  ${JSON.stringify(given)}  ${rows} rows`);
  });
  if (process.env.OUT) writeFileSync(process.env.OUT, `${lines.join('\n')}\n`);
  process.stdout.write(`${lines.join('\n')}\n`);
});

jest.setTimeout(60_000);

describe('real data', () => {
  it.each(Object.keys(SPEC).filter(wanted))('%s: what the check list says', async (text) => {
    expect(SPEC[text]!(await run(text, null, '(no location)'))).toBe(true);
  });
  it.each([...MORE, ...ORDINARY].filter(wanted))('%s', (text) => run(text, null, '(no location)').then(() => {}));
  it.each(FROM_DENVER.filter(wanted))('%s from Denver', (text) => run(text, DENVER, '(from Denver)').then(() => {}));
  it.each(EXTRA.filter(([text]) => wanted(text)))('%s at %s', (text, near) => run(text, near, `(at ${near.join(', ')})`).then(() => {}));
  it.each([['Denver', DENVER], ['Twin Falls', TWIN_FALLS], ['the ocean', OCEAN]] as [string, Point][])('near %s, for Home', async (name, point) => {
    if (!wanted(name)) return;
    const known = await trailsNear(point, { known: true, limit: 8 });
    const others = await trailsNear(point, { limit: 20 });
    say(`\nHome near ${name}: well known ${known.state}, others ${others.state}`);
    known.hits.forEach((hit) => say(`    ${row(hit)}`));
    say('   others:');
    others.hits.slice(0, 8).forEach((hit) => say(`    ${row(hit)}`));
  });
});
