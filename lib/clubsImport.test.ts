import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

import { hikesIn, LINE_POINTS, open } from '../site/lib/import/hikes.ts';
import { ALTITUDE_BLEND, CLIMB_STEP_M, JITTER_FLOOR_M, measure, thin, type Point } from '../site/lib/import/measure.ts';
import { parse } from '../site/lib/import/parse.ts';
import { gpsBlendCorrector } from './altitude.ts';
import { applyAltitudeStep, JITTER_FLOOR_M as APP_JITTER } from './hikeStats.ts';

const { zipSync, gzipSync, strToU8 } = createRequire(new URL('../site/package.json', import.meta.url))('fflate');

const START = Date.UTC(2024, 5, 1, 14);
interface Opts { name?: string; type?: string; times?: boolean; ele?: boolean; n?: number; at?: number; stepS?: number; lon?: number }
const pts = ({ times = true, ele = true, n = 300, at = START, stepS = 20, lon = -83.9 }: Opts = {}) =>
  Array.from({ length: n }, (_, i) =>
    `<trkpt lat="${(34.7 + i * 0.00015).toFixed(6)}" lon="${(lon + Math.sin(i / 9) * 0.0004).toFixed(6)}">${ele ? `<ele>${(500 + i * 0.8).toFixed(1)}</ele>` : ''}${times ? `<time>${new Date(at + i * stepS * 1000).toISOString()}</time>` : ''}</trkpt>`).join('\n');
const trk = (o: Opts = {}) => `<trk><name>${o.name ?? 'Blood Mountain'}</name>${o.type ? `<type>${o.type}</type>` : ''}<trkseg>${pts(o)}</trkseg></trk>`;
const file = (...body: string[]) => `<?xml version="1.0"?>\n<gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1">${body.join('')}</gpx>\n`;

test('a hike comes out with its name, day, distance and climb', async () => {
  const { hikes: [h], problems } = await hikesIn('a.gpx', file(trk()));
  assert.deepEqual(problems, []);
  assert.equal(h!.name, 'Blood Mountain');
  assert.equal(h!.startedAt, '2024-06-01T14:00:00.000Z');
  assert.ok(h!.km > 4.9 && h!.km < 5.6, `${h!.km}`);
  assert.ok(h!.gainM! > 220 && h!.gainM! < 240, `${h!.gainM}`);
  assert.equal(h!.doubt, null);
  assert.ok(h!.line.length <= LINE_POINTS);
  assert.match(h!.key, /^[0-9a-f]{64}$/);
});

test('one file with many hikes gives many hikes (Gaia), and pauses do not split one', async () => {
  const many = await hikesIn('gaia.gpx', file(trk({ name: 'One' }), trk({ name: 'Two', at: START + 9e8 })));
  assert.deepEqual(many.hikes.map((h) => h.name), ['One', 'Two']);
  const paused = await hikesIn('p.gpx', file(`<trk><name>P</name><trkseg>${pts({ n: 100 })}</trkseg><trkseg>${pts({ n: 100, at: START + 8e6 })}</trkseg></trk>`));
  assert.equal(paused.hikes.length, 1);
});

test('nothing is made up: no heights, no times, no hike from a plan', async () => {
  const bare = (await hikesIn('b.gpx', file(trk({ ele: false, times: false })))).hikes[0]!;
  assert.equal(bare.gainM, null);
  assert.equal(bare.startedAt, null);
  assert.equal(bare.movingS, 0);
  assert.equal(bare.doubt, 'no-date');
  const same = (await hikesIn('s.gpx', file(trk({ stepS: 0 })))).hikes[0]!;
  assert.equal(same.startedAt, null, 'one stamp on every point is not a time');
  const plan = await hikesIn('r.gpx', file('<rte><name>Plan</name><rtept lat="1" lon="1"/><rtept lat="2" lon="2"/></rte>'));
  assert.deepEqual([plan.hikes.length, plan.problems[0]!.why], [0, 'route']);
});

test('rides, runs and drives are set aside', async () => {
  const doubt = async (o: Opts) => (await hikesIn('x.gpx', file(trk(o)))).hikes[0]!.doubt;
  assert.equal(await doubt({ type: 'cycling' }), 'other-sport');
  assert.equal(await doubt({ type: 'running' }), 'other-sport');
  assert.equal(await doubt({ type: 'hiking' }), null);
  assert.equal(await doubt({ stepS: 1 }), 'too-fast');
});

test('broken and hostile files are refused without stopping', () => {
  const why = (xml: string) => { const r = parse(xml); return r.ok ? 'ok' : r.why; };
  assert.equal(why('<!DOCTYPE gpx [<!ENTITY a "aaaa">]><gpx></gpx>'), 'broken');
  assert.equal(why('<gpx><trk><trkseg><trkpt lat="1"'), 'broken');
  assert.equal(why('hello'), 'not-gps');
  assert.equal(why('<html><body>Sign in</body></html>'), 'not-gps');
  const odd = parse(file(`<trk><name><![CDATA[Rock & <b>Roll</b>]]> &amp; &#x202e;x</name><trkseg><trkpt lon='-83.9' lat='34.7'/><trkpt lat="999" lon="1"/><trkpt lat="0" lon="0"/><trkpt lat="34.71" lon="-83.9"><ele>x</ele></trkpt></trkseg></trk>`));
  assert.ok(odd.ok);
  assert.equal(odd.ok && odd.activities[0]!.segments[0]!.length, 2);
  assert.ok(odd.ok && !/[<\u202e]/.test(odd.activities[0]!.name), 'names are plain text');
  // Many unclosed tags must not take forever.
  // These took minutes when each tag searched to the end of the file.
  for (const junk of ['<trk><trkseg>', '<trk ', '<name>', '<rte>']) {
    const before = process.cpuUsage();
    parse(`<gpx>${junk.repeat(200_000)}</gpx>`);
    parse(`<gpx><trk><trkseg>${junk.repeat(200_000)}</trkseg></trk></gpx>`);
    const used = process.cpuUsage(before);
    assert.ok((used.user + used.system) / 1000 < 1500, `${junk} is quick`);
  }
  parse(`<gpx><trk><trkseg>${"<trkpt lat='1' lon='1'>".repeat(20_000)}</trkseg></trk></gpx>`);
});

test('TCX from Garmin', async () => {
  const tp = Array.from({ length: 200 }, (_, i) => `<Trackpoint><Time>${new Date(START + i * 2e4).toISOString()}</Time><Position><LatitudeDegrees>${34.7 + i * 0.0002}</LatitudeDegrees><LongitudeDegrees>-83.9</LongitudeDegrees></Position><AltitudeMeters>${500 + i}</AltitudeMeters></Trackpoint>`).join('');
  const { hikes } = await hikesIn('garmin.tcx', `<TrainingCenterDatabase><Activities><Activity Sport="Other"><Id>x</Id><Lap><Track>${tp}</Track></Lap><Notes>Raven Cliffs</Notes></Activity></Activities></TrainingCenterDatabase>`);
  assert.equal(hikes[0]!.name, 'Raven Cliffs');
  assert.equal(hikes[0]!.doubt, null);
  assert.ok(hikes[0]!.km > 4);
});

test('climb and jitter match the app', () => {
  assert.equal(JITTER_FLOOR_M, APP_JITTER);
  let seed = 3;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const track: Point[] = Array.from({ length: 2000 }, (_, i) => ({ lon: -83.9, lat: 34.7 + i * 1e-4, ele: 600 + 200 * Math.sin(i / 200) + rand() * 8, time: START + i * 1e4 }));
  let climb = { elevationGainM: 0, elevationLossM: 0, baseline: null as number | null };
  let smooth: number | null = null;
  const blend = gpsBlendCorrector();
  for (const p of track) {
    smooth = blend.correct(smooth, { altitude: p.ele, latitude: p.lat, longitude: p.lon });
    climb = applyAltitudeStep(climb, smooth);
  }
  assert.equal(measure([track]).gainM, Math.round(climb.elevationGainM));
  assert.deepEqual([ALTITUDE_BLEND, CLIMB_STEP_M], [0.3, 3]);
});

test('thinning keeps the ends and the corners', () => {
  const corner = [...Array.from({ length: 500 }, (_, i) => ({ lon: i / 1e4, lat: 0 })), ...Array.from({ length: 500 }, (_, i) => ({ lon: 0.05, lat: i / 1e4 }))];
  const line = thin(corner, 3);
  assert.deepEqual(line[0], [0, 0]);
  assert.deepEqual(line[2], [0.05, 0.0499]);
  assert.ok(Math.abs(line[1]![0] - 0.05) < 2e-4 && Math.abs(line[1]![1]) < 2e-4);
});

test('529 hikes in a ZIP, with a watch file and junk among them', async () => {
  const entries: Record<string, Uint8Array> = { 'activities/1.fit': strToU8('x'), 'photo.jpg': strToU8('x'), '__MACOSX/._a.gpx': strToU8('x') };
  for (let i = 0; i < 529; i++) {
    const xml = strToU8(file(trk({ name: `Hike ${i}`, at: START - i * 4e8, n: 400, lon: -83.9 + (i % 40) * 0.01 })));
    entries[`activities/${i}.gpx${i % 2 ? '.gz' : ''}`] = i % 2 ? gzipSync(xml) : xml;
  }
  const zip = zipSync(entries);
  const t = performance.now();
  const { files, problems } = open('export.zip', zip);
  assert.deepEqual(problems.map((p) => p.why), ['fit']);
  const keys = new Set<string>();
  for (const f of files) for (const h of (await hikesIn(f.file, f.read())).hikes) keys.add(h.key);
  assert.equal(keys.size, 529);
  assert.ok(performance.now() - t < 20_000);
  // The same export again gives the same fingerprints.
  const again = (await hikesIn(files[0]!.file, files[0]!.read())).hikes[0]!;
  assert.ok(keys.has(again.key));
});

test('a ZIP that lies about its size or holds too much is refused', () => {
  assert.equal(open('bad.zip', new Uint8Array([0x50, 0x4b, 3, 4, 0, 0])).problems[0]!.why, 'broken');
  const big = gzipSync(new Uint8Array(70 * 1024 * 1024));
  assert.throws(() => open('bomb.gpx.gz', big).files[0]!.read(), /too big/);
});
