import assert from 'node:assert/strict';
import { it } from 'node:test';

import { gpxFileName, trailGpx } from './trailGpx.ts';

const trail = {
  name: 'Tom & "Jerry" <Ridge>',
  region: 'Lone Pine, CA',
  source: 'catalog' as const,
  path: { coordinates: [[-118, 36], [-118, 36.01], [-118, 36.02]] },
  elevation_profile: [{ distance_m: 0, elevation_m: 1000 }, { distance_m: 2000, elevation_m: 1200 }],
};

it('writes a track with heights and stops, credited, in the order GPX needs', () => {
  const gpx = trailGpx(trail, [{ name: 'Mirror Lake', kind: 'Lake', atM: 1112 }])!;
  assert.match(gpx, /<name>Tom &amp; &quot;Jerry&quot; &lt;Ridge&gt;<\/name>/);
  assert.match(gpx, /<trkpt lat="36\.010000" lon="-118\.000000"><ele>1100\.0<\/ele>/);
  assert.match(gpx, /OpenStreetMap contributors/);
  assert.ok(gpx.indexOf('<metadata>') < gpx.indexOf('<wpt') && gpx.indexOf('<wpt') < gpx.indexOf('<trk>'));
  assert.equal(gpx.match(/<trkpt/g)?.length, 3);
});

it('leaves out what it does not know', () => {
  const gpx = trailGpx({ ...trail, source: 'user', elevation_profile: [] })!;
  assert.doesNotMatch(gpx, /<ele>|OpenStreetMap/);
  assert.equal(trailGpx({ ...trail, path: { coordinates: [[-118, 36]] } }), null);
});

it('makes a safe file name', () => {
  assert.equal(gpxFileName('Mount Whitney Trail'), 'Mount-Whitney-Trail.gpx');
  assert.equal(gpxFileName('../Señor/Peña: 100%'), 'SenorPena-100.gpx');
  assert.equal(gpxFileName('山道'), 'trail.gpx');
});
