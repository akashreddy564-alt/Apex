import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { answerIdFor, CUTOVER, extendSchedule, FREEZE_DAYS, fold, mergePlaces, passOrder, placesForDay, searchPlaces, toPlace, type Catalog, type Landmark } from './landmarks.ts';
import { cluesFor, dayKey, dayNumber, milesBetween, placeFor, type SummitPlace } from './summit.ts';

const catalog: Catalog = JSON.parse(readFileSync(new URL('../data/landmarks.json', import.meta.url), 'utf8'));
const L = catalog.landmarks;
const places = L.map(toPlace);
const legacy: SummitPlace[] = [
  { id: 'a', name: 'A', elevationM: 1, region: '', country: 'X' },
  { id: 'b', name: 'B', elevationM: 2, region: '', country: 'X' },
];

const LICENCE = [/^cc0/i, /^public domain/i, /^pd/i, /^cc by(-sa)? \d(\.\d)?/i, /^fal$/i, /^attribution$/i, /^copyrighted free use$/i];

test('every landmark is complete: place, kind, country, a free photo with credit', () => {
  assert.ok(L.length >= 30);
  for (const l of L) {
    assert.ok(l.name && l.country && l.country !== 'Unknown', l.id);
    assert.ok(Math.abs(l.lat) <= 90 && Math.abs(l.lon) <= 180, l.id);
    assert.ok(/^https:\/\//.test(l.photo.url), l.id);
    assert.ok(LICENCE.some((re) => re.test(l.photo.licence)), `${l.id} ${l.photo.licence}`);
    assert.ok(l.photo.author.length > 0, l.id);
    assert.ok(l.views >= 12_000, `${l.id} views ${l.views}`);
    if (l.kind === 'mountain' || l.kind === 'volcano') assert.ok(l.elevationM && l.elevationM > 0, `${l.id} height`);
  }
});

test('ids, names and aliases are unique, so every answer can be typed and picked', () => {
  const seen = new Map<string, string>();
  for (const l of L) {
    for (const name of [l.id, l.name, ...l.aliases].map(fold)) {
      const other = seen.get(name);
      assert.ok(!other || other === l.id, `"${name}" names both ${other} and ${l.id}`);
      seen.set(name, l.id);
    }
  }
  for (const p of places) {
    assert.equal(searchPlaces(p.name, places, [])[0]?.id, p.id, `typing ${p.name}`);
    for (const alias of p.aliases ?? []) assert.ok(searchPlaces(alias, places, []).some((q) => q.id === p.id), `alias ${alias}`);
  }
});

test('no two landmarks are the same place under two names', () => {
  for (let i = 0; i < L.length; i++) {
    for (let j = i + 1; j < L.length; j++) {
      const miles = milesBetween([L[i]!.lat, L[i]!.lon], [L[j]!.lat, L[j]!.lon]);
      if (L[i]!.kind === L[j]!.kind) assert.ok(miles > 2, `${L[i]!.id} and ${L[j]!.id} are ${miles.toFixed(1)} mi apart`);
    }
  }
});

test('the clue never says the name', () => {
  for (const l of L) {
    if (!l.clue) continue;
    for (const name of [l.name, ...l.aliases]) assert.ok(!l.clue.toLowerCase().includes(name.toLowerCase()), `${l.id}: ${l.clue}`);
  }
});

test('search folds accents, "Mt." and case', () => {
  assert.equal(fold('Iguazú Falls'), 'iguazu falls');
  assert.equal(fold('Mt. Fuji'), 'mount fuji');
  const fuji = searchPlaces('mt fuji', places, []);
  assert.equal(fuji[0]?.id, 'mount-fuji');
  assert.ok(searchPlaces('iguacu', places, []).some((p) => p.id === 'iguazu-falls'));
  assert.ok(!searchPlaces('mount fuji', places, ['mount-fuji']).some((p) => p.id === 'mount-fuji'));
});

test('the schedule shows every landmark once per pass and never the same kind two days running', () => {
  const n = L.length;
  const start = dayNumber(CUTOVER);
  const days: string[] = [];
  const base = new Date(2026, 11, 3);
  for (let i = 0; i < n * 6; i++) days.push(dayKey(new Date(base.getFullYear(), base.getMonth(), base.getDate() + i)));
  const ids = days.map((d) => answerIdFor(d, L, legacy));
  for (let pass = 0; pass < 6; pass++) assert.equal(new Set(ids.slice(pass * n, pass * n + n)).size, n);
  const kind = new Map(L.map((l) => [l.id, l.kind]));
  let repeats = 0;
  for (let i = 1; i < ids.length; i++) if (kind.get(ids[i]!) === kind.get(ids[i - 1]!)) repeats++;
  assert.equal(repeats, 0);
  assert.equal(dayNumber(days[0]!), start);
  assert.equal(passOrder(L, 0).length, n);
});

test('days before the cutover keep the original rotation', () => {
  assert.equal(answerIdFor('2026-12-02', L, legacy), placeFor('2026-12-02', legacy).id);
  assert.notEqual(answerIdFor(CUTOVER, L, legacy), 'a');
});

test('the ladder ends with the name shape, so the last guess is never blind', () => {
  const falls = places.find((p) => p.kind === 'waterfall')!;
  assert.equal(cluesFor(falls, 0, false)[0]!.value, 'A waterfall');
  const last = cluesFor(falls, 5, false, 'x');
  assert.equal(last[last.length - 1]!.label, 'NAME');
  assert.ok(!cluesFor(falls, 2, false).some((c) => c.label === 'HEIGHT'));
});

test('the merged guess list names every place once, and an old answer still scores', async () => {
  const { HERO_PLACES } = await import('../data/heroPlaces.ts');
  const { ANSWER_IDS, DECOYS, DISPLAY_NAMES } = await import('./summit.ts');
  const legacy: SummitPlace[] = HERO_PLACES.filter((p) => (ANSWER_IDS as readonly string[]).includes(p.id)).map((p) => ({
    id: p.id,
    name: DISPLAY_NAMES[p.id] ?? p.name,
    elevationM: p.elevationM,
    region: p.region,
    country: p.country,
  }));
  const { searchable, all } = mergePlaces(places, [...legacy, ...DECOYS]);
  const seen = new Map<string, string>();
  for (const p of searchable) {
    for (const name of [p.name, ...(p.aliases ?? [])].map(fold)) {
      assert.ok(!seen.has(name) || seen.get(name) === p.id, `"${name}" is both ${seen.get(name)} and ${p.id}`);
      seen.set(name, p.id);
    }
  }
  for (const p of [...legacy, ...DECOYS]) assert.ok(all.has(p.id), p.id);
  // A past day whose answer is the original Eiger: that Eiger is the one you can pick.
  const day = placesForDay(searchable, all, 'eiger-north-face');
  const eigers = searchPlaces('Eiger', day, []).filter((p) => fold(p.name) === 'eiger');
  assert.deepEqual(eigers.map((p) => p.id), ['eiger-north-face']);
});

test('the shipped schedule shows every landmark once per pass, never one kind twice in a row, three years out', () => {
  const schedule = catalog.schedule!;
  assert.ok(schedule, 'data/landmarks.json has a schedule');
  assert.equal(schedule.start, CUTOVER);
  const ids = new Set(L.map((l) => l.id));
  for (const pass of schedule.passes) {
    assert.equal(pass.length, L.length);
    assert.deepEqual(new Set(pass), ids);
  }
  const kind = new Map(L.map((l) => [l.id, l.kind]));
  const days = schedule.passes.flat();
  assert.ok(days.length >= 3 * 365);
  for (let i = 1; i < days.length; i++) assert.notEqual(kind.get(days[i]!), kind.get(days[i - 1]!), `day ${i}: ${days[i - 1]} then ${days[i]}`);
  // The app reads the schedule, day by day.
  const base = new Date(2026, 11, 3);
  for (let i = 0; i < 30; i++) {
    const day = dayKey(new Date(base.getFullYear(), base.getMonth(), base.getDate() + i));
    assert.equal(answerIdFor(day, L, legacy, schedule), days[i]);
  }
});

test('a rebuild keeps every day through the frozen window, takes new landmarks after it, and refuses to drop a frozen one', () => {
  const old = catalog.schedule!;
  const today = 40;
  const extra: Landmark = { ...L[0]!, id: 'test-new-falls', name: 'Test New Falls', aliases: [], kind: 'waterfall' };
  const next = extendSchedule([...L, extra], old, today, 365);
  const before = old.passes.flat();
  const after = next.passes.flat();
  assert.deepEqual(after.slice(0, today + 1 + FREEZE_DAYS), before.slice(0, today + 1 + FREEZE_DAYS));
  assert.ok(after.indexOf('test-new-falls') > today + FREEZE_DAYS, 'the new landmark comes after the frozen days');
  assert.equal(new Set(next.passes[0]).size, L.length + 1, 'and joins the pass in progress');
  const frozenId = before[today]!;
  assert.throws(() => extendSchedule(L.filter((l) => l.id !== frozenId), old, today, 365), /frozen/);
});
