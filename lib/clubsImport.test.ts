import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

import { dayAt, hikesIn, LINE_POINTS, open } from '../site/lib/import/hikes.ts';
import { ALTITUDE_BLEND, CLIMB_STEP_M, JITTER_FLOOR_M, measure, shapeOf, thin, type Point } from '../site/lib/import/measure.ts';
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
  assert.equal(h!.day, '2024-06-01');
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
  assert.equal(bare.day, null);
  assert.equal(bare.movingS, 0);
  assert.equal(bare.doubt, 'no-date');
  const same = (await hikesIn('s.gpx', file(trk({ stepS: 0 })))).hikes[0]!;
  assert.equal(same.day, null, 'one stamp on every point is not a time');
  const plan = (await hikesIn('r.gpx', file('<rte><name>Plan</name><rtept lat="34.7" lon="-83.9"><name>Home</name></rtept><rtept lat="34.72" lon="-83.9"/></rte>'))).hikes[0]!;
  assert.deepEqual([plan.name, plan.planned, plan.doubt, plan.day, plan.km > 2.2], ['Plan', true, 'planned', null, true]);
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

test('GPX 1.0, prefixes, extensions and comments', async () => {
  const p = (pre: string) => Array.from({ length: 60 }, (_, i) => `<${pre}trkpt lat="${34.7 + i * 0.0003}" lon="-83.9"><${pre}ele>${500 + i}</${pre}ele><${pre}time>${new Date(START + i * 3e4).toISOString()}</${pre}time><${pre}extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>120</gpxtpx:hr></gpxtpx:TrackPointExtension></${pre}extensions></${pre}trkpt>`).join('');
  for (const xml of [
    `<gpx version="1.0" xmlns="http://www.topografix.com/GPX/1/0"><name>f</name><trk><name>A</name><trkseg>${p('')}</trkseg></trk></gpx>`,
    `<g:gpx version="1.1" xmlns:g="http://www.topografix.com/GPX/1/1"><!-- <g:trk><g:name>no</g:name></g:trk> --><g:trk><g:name>A</g:name><g:link href="https://x.test/y"><g:text>z</g:text></g:link><g:trkseg>${p('g:')}</g:trkseg></g:trk></g:gpx>`,
  ]) {
    const { hikes, problems } = await hikesIn('a.gpx', xml);
    assert.deepEqual([hikes.length, problems.length, hikes[0]!.name, hikes[0]!.doubt], [1, 0, 'A', null]);
    assert.ok(hikes[0]!.km > 1.9 && hikes[0]!.km < 2.1);
  }
});

test('a track and a plan in one file are two choices', async () => {
  const both = await hikesIn('b.gpx', file(trk({ name: 'Walked' }), '<rte><name>Drawn</name><rtept lat="34.7" lon="-83.9"/><rtept lat="34.75" lon="-83.9"/></rte>'));
  assert.deepEqual(both.hikes.map((h) => [h.name, h.planned]), [['Walked', false], ['Drawn', true]]);
});

test('the ground and the climb between two stretches are not counted', () => {
  const at = (i: number, ele: number, lat = 34.7): Point => ({ lon: -83.9, lat: lat + i * 1e-4, ele, time: START + i * 1e4 });
  const one = Array.from({ length: 50 }, (_, i) => at(i, 500));
  const two = Array.from({ length: 50 }, (_, i) => at(i + 100, 900, 34.75));
  const m = measure([one, two]);
  assert.equal(m.gainM, 0);
  assert.ok(m.km > 1 && m.km < 1.15, `${m.km}`);
});

test('a watch that loses itself does not add miles, and repeated points add nothing', () => {
  const line = Array.from({ length: 200 }, (_, i): Point => ({ lon: -83.9, lat: 34.7 + i * 1e-4, ele: 500, time: START + i * 1e4 }));
  const clean = measure([line]);
  const odd = measure([line.toSpliced(100, 0, { lon: -80, lat: 30, ele: 500, time: START + 100 * 1e4 })]);
  assert.deepEqual([odd.km, odd.jumps], [clean.km, 1]);
  assert.equal(measure([line.flatMap((p) => [p, p, p])]).km, clean.km);
  const moved = line.map((p, i) => (i < 100 ? p : { ...p, lat: p.lat + 1, time: null }));
  assert.ok(measure([moved]).km < clean.km + 0.1, 'a jump that lasts is a gap, not a hike');
});

test('the day is the one at the trail, either side of midnight UTC', () => {
  assert.equal(dayAt(Date.UTC(2026, 6, 5, 1, 30), -83.9), '2026-07-04');
  assert.equal(dayAt(Date.UTC(2026, 6, 4, 22), 151), '2026-07-05');
  assert.equal(dayAt(Date.UTC(2026, 2, 8, 12), -83.9), '2026-03-08', 'the day the clocks change');
});

test('loops, there-and-back and one way', () => {
  const go = (f: (i: number) => [number, number]) => Array.from({ length: 400 }, (_, i): Point => { const [x, y] = f(i); return { lon: -83.9 + x, lat: 34.7 + y, ele: null, time: null }; });
  assert.equal(shapeOf(go((i) => [0.01 * Math.sin((i / 399) * 2 * Math.PI), 0.01 * Math.cos((i / 399) * 2 * Math.PI)])), 'loop');
  assert.equal(shapeOf(go((i) => [0, 0.02 * (i < 200 ? i : 399 - i) / 200])), 'out-and-back');
  assert.equal(shapeOf(go((i) => [0, 0.0001 * i])), 'point-to-point');
});

test('too many points or tracks stop before they are measured', () => {
  const r = parse(`<gpx>${'<trk><trkseg><trkpt lat="1" lon="1"/><trkpt lat="1.1" lon="1"/></trkseg></trk>'.repeat(5_001)}</gpx>`);
  assert.deepEqual(r, { ok: false, why: 'too-many-tracks' });
  const p = parse(`<gpx><trk><trkseg>${'<trkpt lat="1" lon="1"/>'.repeat(400_001)}</trkseg></trk></gpx>`);
  assert.deepEqual(p, { ok: false, why: 'too-many-points' });
});
