import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ANSWER_IDS,
  DECOYS,
  bearing,
  cluesFor,
  compassPoint,
  dayNumber,
  hintFor,
  nameShape,
  milesBetween,
  PLACE_COORDS,
  placeFor,
  proximityTone,
  regionMapUrl,
  regionWindow,
  reveal,
  shareGridText,
  shareLine,
  stateOf,
  streakFrom,
  type SummitPlace,
} from './summit.ts';

const places: SummitPlace[] = Object.keys(PLACE_COORDS).slice(0, 23).map((id, i) => ({
  id,
  name: id,
  elevationM: 1000 + i * 100,
  region: 'r',
  country: i < 5 ? 'USA' : 'Elsewhere',
}));

test('every answer and decoy has coordinates, and answers are distinct from decoys', () => {
  for (const id of [...ANSWER_IDS, ...DECOYS.map((d) => d.id)]) assert.ok(PLACE_COORDS[id], id);
  assert.equal(new Set([...ANSWER_IDS, ...DECOYS.map((d) => d.id)]).size, ANSWER_IDS.length + DECOYS.length);
  assert.ok(ANSWER_IDS.length >= 15);
  for (const [lat, lon] of Object.values(PLACE_COORDS)) {
    assert.ok(Math.abs(lat) <= 90 && Math.abs(lon) <= 180);
  }
});

test('the same day gives the same place, and every place comes once per pass', () => {
  assert.equal(placeFor('2026-11-27', places).id, placeFor('2026-11-27', places).id);
  const start = 23 * 4; // a whole pass
  const seen = new Set<string>();
  for (let i = 0; i < 23; i++) {
    const d = new Date(Date.UTC(2026, 0, 1 + start + i));
    const key = d.toISOString().slice(0, 10);
    seen.add(placeFor(key, places).id);
  }
  assert.equal(seen.size, 23);
});

test('dayNumber counts calendar days', () => {
  assert.equal(dayNumber('2026-01-01'), 0);
  assert.equal(dayNumber('2026-03-09'), 67);
});

test('distance and direction are right for known pairs', () => {
  const everest = PLACE_COORDS['mount-everest']!;
  const k2 = PLACE_COORDS.k2!;
  const miles = milesBetween(everest, k2);
  assert.ok(miles > 800 && miles < 900, `Everest to K2 ${miles}`);
  assert.equal(compassPoint(bearing(everest, k2)), 'NW');
  assert.equal(compassPoint(0), 'N');
  assert.equal(compassPoint(359), 'N');
  assert.equal(compassPoint(135), 'SE');
});

test('hints point from the guess toward the answer', () => {
  const rainier: SummitPlace = { id: 'mount-rainier', name: 'Rainier', elevationM: 4392, region: '', country: 'USA' };
  const whitney: SummitPlace = { id: 'mount-whitney', name: 'Whitney', elevationM: 4421, region: '', country: 'USA' };
  const h = hintFor(rainier, whitney);
  assert.equal(h.correct, false);
  assert.equal(h.elevationFt, 95);
  assert.equal(h.direction, 'S');
  assert.ok(h.sameCountry);
  assert.equal(hintFor(whitney, whitney).correct, true);
});

test('the photo opens up with each wrong guess and fully when finished', () => {
  assert.ok(reveal(0, false).scale > reveal(3, false).scale);
  assert.ok(reveal(0, false).blur > reveal(5, false).blur);
  assert.deepEqual(reveal(2, true), { scale: 1, blur: 0 });
});

test('game state and share line', () => {
  assert.equal(stateOf([], 'a'), 'playing');
  assert.equal(stateOf(['b', 'a'], 'a'), 'won');
  assert.equal(stateOf(['b', 'c', 'd', 'e', 'f', 'g'], 'a'), 'lost');
  assert.equal(shareLine('2026-01-03', ['b', 'a'], 'a'), 'Summit #3 · 2/6');
  assert.equal(shareLine('2026-01-03', ['b', 'c', 'd', 'e', 'f', 'g'], 'a'), 'Summit #3 · X/6');
});

test('streak counts back from today or yesterday', () => {
  assert.deepEqual(streakFrom(['2026-11-25', '2026-11-26', '2026-11-27'], '2026-11-27'), { current: 3, best: 3 });
  assert.deepEqual(streakFrom(['2026-11-25', '2026-11-26'], '2026-11-27'), { current: 2, best: 2 });
  assert.deepEqual(streakFrom(['2026-11-20', '2026-11-21', '2026-11-22'], '2026-11-28'), { current: 0, best: 3 });
});

test('cluesFor shows the kind first, then country, region and height, a redacted fact, and the name shape last', () => {
  const peak: SummitPlace = { id: 'mount-rainier', name: 'Mount Rainier', elevationM: 4392, region: 'Cascades', country: 'USA', aliases: ['Tahoma'] };
  const labels = (wrong: number) => cluesFor(peak, wrong, false, 'Mount Rainier, or Tahoma, is icy.').map((c) => c.label);
  assert.deepEqual(labels(0), ['TODAY']);
  assert.deepEqual(labels(1), ['TODAY', 'COUNTRY']);
  assert.deepEqual(labels(2), ['TODAY', 'COUNTRY', 'REGION', 'HEIGHT']);
  assert.deepEqual(labels(3), ['TODAY', 'COUNTRY', 'REGION', 'HEIGHT', 'CLUE']);
  assert.deepEqual(labels(5).at(-1), 'NAME');
  assert.equal(cluesFor(peak, 3, false, 'Mount Rainier, or Tahoma, is icy.').find((c) => c.label === 'CLUE')!.value, 'this place, or this place, is icy.');
  assert.ok(!cluesFor(peak, 0, true, 'x').some((c) => c.label === 'NAME'));
  const falls: SummitPlace = { id: 'f', name: 'Victoria Falls', elevationM: null, region: '', country: 'Zambia', kind: 'waterfall' };
  assert.equal(cluesFor(falls, 0, false)[0]!.value, 'A waterfall');
  assert.ok(!cluesFor(falls, 2, false).some((c) => c.label === 'HEIGHT' || c.label === 'REGION'));
  assert.equal(nameShape('Victoria Falls'), 'V… · 2 words');
  assert.equal(nameShape('Mount Elbrus'), 'Mount E… · 2 words');
  assert.equal(nameShape('K2'), 'K… · 1 word');
});

test('elevation hints only compare peak to peak', () => {
  const peak: SummitPlace = { id: 'mount-rainier', name: 'Mount Rainier', elevationM: 4392, region: '', country: 'USA' };
  const falls: SummitPlace = { id: 'f', name: 'Falls', elevationM: null, region: '', country: 'USA', kind: 'waterfall', coords: [47, -121] };
  assert.equal(hintFor(falls, peak).elevationFt, null);
  assert.equal(hintFor(peak, falls).sameKind, false);
  assert.ok(hintFor(falls, peak).miles > 0);
});

test('regionWindow shrinks with each miss and builds a Mapbox URL when token is present', () => {
  const rainier: SummitPlace = { id: 'mount-rainier', name: 'Mount Rainier', elevationM: 4392, region: '', country: 'USA' };
  const w0 = regionWindow('2026-11-28', rainier, 0, false)!;
  const w3 = regionWindow('2026-11-28', rainier, 3, false)!;
  const wDone = regionWindow('2026-11-28', rainier, 3, true)!;
  assert.ok(w0.radiusMiles > w3.radiusMiles);
  assert.ok(w3.zoom > w0.zoom);
  assert.equal(wDone.radiusMiles, 0);
  assert.equal(regionMapUrl(w0, undefined, true), null);
  const url = regionMapUrl(w0, 'pk.test', false)!;
  assert.ok(url.includes('api.mapbox.com') && url.includes('outdoors-v12'));
});

test('proximityTone and shareGridText build spoiler-free emoji results', () => {
  const rainier: SummitPlace = { id: 'mount-rainier', name: 'Mount Rainier', elevationM: 4392, region: 'Cascades', country: 'USA' };
  const hood: SummitPlace = { id: 'mount-hood', name: 'Mount Hood', elevationM: 3429, region: 'Cascades', country: 'USA' };
  const fuji: SummitPlace = { id: 'mount-fuji', name: 'Mount Fuji', elevationM: 3776, region: 'Honshu', country: 'Japan' };
  assert.equal(proximityTone(hintFor(hood, rainier)), 'hot');
  assert.equal(proximityTone(hintFor(fuji, rainier)), 'cold');
  const text = shareGridText('2026-01-03', ['mount-fuji', 'mount-hood', 'mount-rainier'], rainier, [rainier, hood, fuji]);
  assert.ok(text.includes('Apex Summit #3 · 3/6'));
  assert.ok(text.includes('⬜🟩🟩'));
});
