import assert from 'node:assert/strict';
import { it } from 'node:test';

import { hardestStretch, mileByMile, mileLabel, stretchMiles } from './mileByMile.ts';

const MI = 1609.344;
/** `miles` long, `n` samples, height from a function of miles. */
const profile = (miles: number, n: number, height: (mi: number) => number) =>
  Array.from({ length: n + 1 }, (_, i) => ({ distance_m: (miles * MI * i) / n, elevation_m: height((miles * i) / n) }));

it('splits a trail into miles, with the last bit on its own', () => {
  const rows = mileByMile(profile(3.5, 35, (mi) => 1000 + mi * 100));
  assert.deepEqual(rows.map((r) => mileLabel(r.toMi)), ['1', '2', '3', '3.5']);
  assert.deepEqual(rows.map((r) => r.gainFt), [330, 330, 330, 160]);
  assert.equal(rows[3].endFt, Math.round(1350 * 3.28084));
});

it('keeps climb and descent apart', () => {
  const [first] = mileByMile(profile(2, 40, (mi) => (mi <= 0.5 ? 1000 + mi * 100 : 1050 - (mi - 0.5) * 60)));
  assert.equal(first.gainFt, 160);
  assert.equal(first.lossFt, 100);
});

it('joins a sliver to the mile before it', () => {
  assert.deepEqual(mileByMile(profile(3.05, 60, () => 5)).map((r) => mileLabel(r.toMi)), ['1', '2', '3']);
  assert.equal(mileByMile(profile(3.05, 60, () => 5)).length, 3);
});

it('uses longer stretches when the trail is long or its heights are sparse', () => {
  assert.equal(stretchMiles(profile(30, 80, () => 0)), 5);
  assert.equal(stretchMiles(profile(10, 6, () => 0)), 5);
  assert.equal(stretchMiles(profile(2650, 80, () => 0)), 250);
  assert.equal(stretchMiles(profile(1.5, 80, () => 0)), null);
  assert.deepEqual(mileByMile([]), []);
});

it('names a hardest mile only when it is hard, and never the short last bit', () => {
  const hard = mileByMile(profile(3.3, 66, (mi) => (mi < 1 ? 0 : mi < 2 ? (mi - 1) * 250 : mi < 3 ? 250 : 250 + (mi - 3) * 900)));
  assert.equal(mileLabel(hardestStretch(hard)!.toMi), '2');
  assert.equal(hardestStretch(mileByMile(profile(3, 60, (mi) => mi * 10))), null);
});
