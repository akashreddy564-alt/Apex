import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { SearchPlace } from './searchPlaces.ts';
import { parseSearch } from './searchText.ts';
import {
  arrange, awayLabel, bestHit, containing, dedupeHits, emptyNote, exactHits, isGeneralNote, meansNearMe, nearestHits, pickKnown, resolveSearch,
  SIZE_LATER_NOTE, sizeNote, sizeWords, statusOf, trailHits,
  type TrailHit,
} from './trailSearchRules.ts';

const MILE = 1609.344;
/** One degree of latitude is about 69 miles. */
const north = (miles: number): [number, number] => [-105, 39 + miles / 69.1];
const hit = (id: string, over: Partial<TrailHit> = {}): TrailHit => ({
  id, name: id, region: '', tag: null, wellKnown: false, point: null, awayM: null, ...over,
});
const away = (count: number, miles: number, prefix: string) =>
  Array.from({ length: count }, (_, i) => hit(`${prefix}${i}`, { awayM: miles * MILE }));
const ids = (hits: TrailHit[]) => hits.map((h) => h.id);
const place = (name: string, state: string | null, over: Partial<SearchPlace> = {}): SearchPlace => ({
  id: `${name}-${state}`, name, label: `${name}, ${state}`, kind: 'town', state, point: [-105, 39], languages: 0, ...over,
});

describe('pickKnown', () => {
  it('keeps to 40 miles when 6 or more are there', () => {
    assert.equal(pickKnown([...away(6, 39, 'a'), ...away(3, 50, 'b')], null).length, 6);
  });
  it('looks 60 miles out when fewer are', () => {
    assert.deepEqual(ids(pickKnown([...away(5, 39, 'a'), ...away(2, 59, 'b'), ...away(2, 61, 'c')], null)), ['a0', 'a1', 'a2', 'a3', 'a4', 'b0', 'b1']);
  });
  it('a set radius wins', () => {
    assert.deepEqual(ids(pickKnown([...away(2, 4, 'a'), ...away(2, 6, 'b')], 5 * MILE)), ['a0', 'a1']);
  });
  it('gives at most 10, in order, and keeps trails with no distance (a whole state)', () => {
    assert.equal(pickKnown(away(12, 10, 'a'), null).length, 10);
    assert.equal(pickKnown([hit('x'), hit('y')], null).length, 2);
  });
});

describe('dedupeHits', () => {
  const lake = (id: string, miles: number, name = 'Lake Trail') => hit(id, { name, point: north(miles) });
  it('keeps two of a name 10 miles apart, drops one 1 mile apart', () => {
    assert.deepEqual(ids(dedupeHits([lake('a', 0), lake('b', 10)])), ['a', 'b']);
    assert.deepEqual(ids(dedupeHits([lake('a', 0), lake('b', 1, 'LAKE  trail')])), ['a']);
  });
  it('drops a repeated id, keeps a same name with no point', () => {
    assert.deepEqual(ids(dedupeHits([hit('a'), hit('a')])), ['a']);
    assert.deepEqual(ids(dedupeHits([lake('a', 0), hit('b', { name: 'Lake Trail' })])), ['a', 'b']);
  });
  it('does not confuse names without Latin letters', () => {
    assert.equal(dedupeHits([lake('a', 0, '山道'), lake('b', 0, '川道')]).length, 2);
  });
});

describe('awayLabel', () => {
  it('one decimal under 10 miles, whole from 10', () => {
    for (const [miles, label] of [[0.4, '0.4 mi away'], [9.94, '9.9 mi away'], [9.96, '10 mi away'], [0, '0.1 mi away'], [0.04, '0.1 mi away'], [10.4, '10 mi away'], [14.2, '14 mi away']] as const) {
      assert.equal(awayLabel(miles * MILE), label);
    }
    assert.equal(awayLabel(null), null);
  });
});

describe('trailHits', () => {
  const row = { id: 'a', name: 'Mount Si', region: 'North Bend, WA', tag: 'summit', well_known: true, lon: '-121.7', lat: 47.5, away_m: '1609' };
  it('reads a row, with numbers as strings', () => {
    assert.deepEqual(trailHits([row]), [
      { id: 'a', name: 'Mount Si', region: 'North Bend, WA', tag: 'summit', wellKnown: true, point: [-121.7, 47.5], awayM: 1609 },
    ]);
  });
  it('skips bad rows and blanks bad values', () => {
    assert.deepEqual(trailHits([null, 3, {}, { id: 'x' }, { id: 4, name: 'n' }, { id: 'y', name: ' ' }]), []);
    assert.deepEqual(trailHits([{ id: 'b', name: 'B', tag: 'zoo', lon: null, lat: 1, away_m: 'far' }]), [hit('b', { name: 'B' })]);
    assert.deepEqual(trailHits({ oops: true }), []);
  });
});

describe('bestHit', () => {
  it('ignores case, accents, punctuation and a trailing trail', () => {
    const hits = [hit('1', { name: 'Devils Lake Loop' }), hit('2', { name: "Dévil's Lake Trail" }), hit('3', { name: 'Devils Lake' })];
    assert.equal(bestHit('devil’s lake', hits)?.id, '2');
    assert.equal(bestHit('Devils-Lake trail', hits)?.id, '2');
    assert.equal(bestHit('Devils', hits), null);
    assert.equal(bestHit('🏔', [hit('x', { name: '⛰' })]), null);
  });
});

describe('containing', () => {
  it('keeps names holding the typed text, folded', () => {
    const hits = ['Dog Canyon National Recreation Trail', 'Dogwood Canyon', 'Old Dog-Canyon'].map((name) => hit(name));
    assert.deepEqual(ids(containing(['dog canyon trail'], hits)), ['Dog Canyon National Recreation Trail', 'Old Dog-Canyon']);
    assert.deepEqual(containing(['🏔', ''], hits), []);
  });
  it('wants the text at the start of a word', () => {
    const hits = ['James Peak Trail', 'Ames High Loop', 'Whetstone Mountain', 'Stone Mountain Loop', 'Old (Stone) Mountain'].map((name) => hit(name));
    assert.deepEqual(ids(containing(['ames'], hits)), ['Ames High Loop']);
    assert.deepEqual(ids(containing(['stone mountain'], hits)), ['Stone Mountain Loop', 'Old (Stone) Mountain']);
  });
});

describe('exactHits', () => {
  it('only that name, nearest first; the order given without distances', () => {
    const lake = (id: string, awayM: number | null, name = 'Lake Trail') => hit(id, { name, awayM });
    assert.deepEqual(ids(exactHits('Lake Trail', [lake('far', 900), lake('x', 1, 'Lake Trail Loop'), lake('?', null), lake('near', 20, 'Lake')])), ['near', 'far', '?']);
    assert.deepEqual(ids(exactHits('Lake Trail', [lake('a', null), lake('b', null)])), ['a', 'b']);
  });
});

describe('nearestHits', () => {
  it('measures, sorts and cuts; skips hits with no point', () => {
    const at = (id: string, miles: number) => hit(id, { point: north(miles) });
    const found = nearestHits([at('b', 20), hit('none'), at('far', 61), at('a', 1)], north(0), 60 * MILE, 20);
    assert.deepEqual(ids(found), ['a', 'b']);
    assert.equal(awayLabel(found[0]!.awayM), '1.0 mi away');
    assert.equal(nearestHits(Array.from({ length: 30 }, (_, i) => at(`${i}`, i)), north(0), 60 * MILE, 20).length, 20);
  });
});

describe('meansNearMe', () => {
  it('near me, filter words alone and filler words alone', () => {
    for (const text of ['waterfalls near me', 'easy waterfalls', 'trails', 'best hikes', 'dog friendly hikes']) {
      assert.equal(meansNearMe(parseSearch(text)), true, text);
    }
    for (const text of ['Denver', 'waterfalls in Colorado', 'Colorado', 'easy hikes near Atlanta', '  ', ' , ']) {
      assert.equal(meansNearMe(parseSearch(text)), false, text);
    }
  });
});

describe('resolveSearch', () => {
  const resolve = (text: string, places: SearchPlace[], over: { best?: boolean; picked?: SearchPlace } = {}) =>
    resolveSearch(parseSearch(text), places, null, over.best ?? false, over.picked);

  it('the whole text as a place wins over the request in it', () => {
    const park = place('Hard Labor Creek', 'GA', { kind: 'outdoors' });
    const r = resolve('Hard Labor Creek', [place('Labor Creek', 'TX'), park]);
    assert.equal(r.place, park);
    assert.equal(r.request, null);
    assert.equal(resolve('Mount Washington', [place('Mount', 'WA'), place('Mount Washington', 'NH')]).place?.state, 'NH');
  });
  it('keeps notes for words that are not part of the place', () => {
    assert.deepEqual(resolve('dog friendly hikes Denver', [place('Denver', 'CO')]).unsupported, ['dogs']);
  });
  it('then the place and state in the request', () => {
    const r = resolve('waterfalls near Boulder, CO', [place('Boulder', 'MT'), place('Boulder', 'CO')]);
    assert.equal(r.place?.state, 'CO');
    assert.equal(r.request?.filters.feature, 'waterfall');
  });
  it('without a request, the name and state', () => {
    assert.equal(resolve('boulder colorado', [place('Boulder', 'MT'), place('Boulder', 'CO')]).place?.state, 'CO');
  });
  it('a state is the state, with at most 3 towns of that name beside it', () => {
    const towns = ['DC', 'PA', 'UT', 'MO'].map((s) => place('Washington', s));
    const r = resolve('Washington', [...towns, place('Washington', 'VA', { kind: 'outdoors', languages: 40 })]);
    assert.equal(r.place?.id, 'state:WA');
    assert.equal(r.also.length, 3);
    assert.ok(r.also.every((p) => p.kind === 'town'));
  });
  it('a request with only a state uses the state and keeps its filters', () => {
    const r = resolve('waterfalls in Colorado', []);
    assert.equal(r.place?.id, 'state:CO');
    assert.equal(r.request?.filters.feature, 'waterfall');
  });
  it('a town holding request words, with its state', () => {
    for (const [text, name, state] of [['Mammoth Lakes, CA', 'Mammoth Lakes', 'CA'], ['Short Hills, NJ', 'Short Hills', 'NJ'], ['Summit, NJ', 'Summit', 'NJ']] as const) {
      const r = resolve(text, [place('Hills', state), place(name, 'ZZ'), place(name, state)]);
      assert.deepEqual([r.place?.name, r.place?.state, r.request], [name, state, null], text);
    }
    // A stated state stays the area, even if a town had that name.
    assert.equal(resolve('waterfalls in Colorado', [place('Waterfalls', 'CO')]).place?.id, 'state:CO');
    assert.equal(resolve('summits Colorado', []).place?.id, 'state:CO');
  });
  it('words after a connecting word are the place first, then filters', () => {
    const lakes = resolve('easy hikes near Mammoth Lakes', [place('Mammoth', 'WY'), place('Mammoth Lakes', 'CA')]);
    assert.deepEqual([lakes.place?.name, lakes.request?.filters], ['Mammoth Lakes', { effort: 'easier' }]);
    const falls = resolve('hikes near Denver waterfalls', [place('Denver', 'CO')]);
    assert.deepEqual([falls.place?.name, falls.request?.filters], ['Denver', { feature: 'waterfall' }]);
    assert.equal(resolve('easy hikes near Mount Washington', [place('Mount Washington', 'NH')]).place?.state, 'NH');
    const picked = resolve('easy hikes near Mammoth Lakes', [], { picked: place('Mammoth Lakes', 'CA') });
    assert.deepEqual(picked.request?.filters, { effort: 'easier' });
  });
  it('request words and a state keep the state beside a trail of that name', () => {
    const lake = resolve('Dog Lake, UT', [place('Lake', 'UT')], { best: true });
    assert.deepEqual([lake.place?.id, lake.request?.filters.feature, lake.unsupported], ['state:UT', 'lake', []]);
    const falls = resolve('waterfalls Colorado', [], { best: true });
    assert.deepEqual([falls.place?.id, falls.request?.filters.feature], ['state:CO', 'waterfall']);
  });
  it('a trail of that exact name drops the request and the notes', () => {
    const ravine = resolve('Steep Ravine', [place('Ravine', 'PA')], { best: true });
    assert.deepEqual([ravine.place, ravine.request, ravine.unsupported], [null, null, []]);
    const dog = resolve('Dog Mountain', [place('Mountain', 'WI')], { best: true });
    assert.deepEqual([dog.place, dog.request, dog.unsupported], [null, null, []]);
    assert.equal(resolve('Stone Mountain', [place('Stone Mountain', 'GA')], { best: true }).place?.state, 'GA');
  });
  it('a picked place wins; the request stays unless the text names that place', () => {
    const denver = place('Denver', 'CO');
    assert.equal(resolve('waterfalls near Denv', [], { picked: denver }).request?.filters.feature, 'waterfall');
    const park = place('Hard Labor Creek', 'GA');
    const r = resolve('Hard Labor Creek', [], { picked: park });
    assert.deepEqual([r.place, r.request], [park, null]);
  });
});

describe('arrange', () => {
  it('shows each trail once: yours, best, known, more, named', () => {
    const all = ['y', 'b', 'k', 'm', 'n'].map((id) => hit(id));
    const [y, b, k, m] = all as [TrailHit, TrailHit, TrailHit, TrailHit];
    const r = arrange({ yours: [y], best: b, known: [y, b, k], rest: [y, b, k, m], named: all }, null);
    assert.deepEqual([ids(r.yours), r.best?.id, ids(r.known), ids(r.more), ids(r.named)], [['y'], 'b', ['k'], ['m'], ['n']]);
  });
  it('drops a repeat of a nearby name across sections', () => {
    const mine = hit('mine', { name: 'Lake Trail', point: north(0) });
    const copy = hit('copy', { name: 'Lake Trail', point: north(1) });
    const r = arrange({ yours: [mine], best: copy, known: [copy], rest: [copy], named: [copy] }, null);
    assert.deepEqual([r.best, r.known, r.more, r.named], [null, [], [], []]);
  });
  it('caps more at 20; well-known trails that did not fit stay in it', () => {
    const known = away(12, 10, 'k');
    const r = arrange({ yours: [], best: null, known, rest: [...known, ...away(30, 20, 'm')], named: [] }, null);
    assert.equal(r.known.length, 10);
    assert.deepEqual([r.more.length, r.more[0]?.id, r.more[1]?.id], [20, 'k10', 'k11']);
  });
});

describe('emptyNote', () => {
  const denver = place('Denver', 'CO');
  const colorado = place('Colorado', 'CO', { kind: 'state', label: 'Colorado', point: null });
  it('names the filter and the radius in use', () => {
    assert.equal(emptyNote({ feature: 'waterfall' }, null, 96_561), 'No waterfall trails within 60 miles.');
    assert.equal(emptyNote({ effort: 'easier' }, denver, 8_047), 'No easier trails within 5 miles.');
    assert.equal(emptyNote({ shape: 'out-and-back' }, denver, 1_609), 'No out-and-back trails within 1 mile.');
    assert.equal(emptyNote({ feature: 'lake', effort: 'harder', shape: 'loop' }, denver, 96_561), 'No harder loop lake trails within 60 miles.');
    assert.equal(emptyNote({ feature: 'waterfall' }, colorado, 96_561), 'No waterfall trails in Colorado yet.');
  });
  it('without filters says where', () => {
    assert.equal(emptyNote({}, null, 96_561), 'No trails in Apex within 60 miles of you yet.');
    assert.equal(emptyNote({ feature: undefined }, denver, 96_561), 'No trails in Apex within 60 miles of Denver, CO yet.');
    assert.equal(emptyNote({}, colorado, 96_561), 'No trails in Apex in Colorado yet.');
  });
});

describe('statusOf', () => {
  it('a failure only counts when nothing came back', () => {
    assert.equal(statusOf(['failed', 'ok'], true), 'ready');
    assert.equal(statusOf(['failed', 'ok'], false), 'failed');
    assert.equal(statusOf(['offline', 'offline', 'skipped'], false), 'offline');
    assert.equal(statusOf(['offline', 'failed'], false), 'failed');
    assert.equal(statusOf(['offline', 'stalled'], false), 'offline');
    assert.equal(statusOf(['stalled', 'ok'], false), 'failed');
    assert.equal(statusOf(['stalled'], false), 'failed');
    assert.equal(statusOf(['ok', 'missing', 'skipped'], false), 'ready');
    assert.equal(statusOf([], false), 'ready');
  });
});

describe('mt and mtn in trail names', () => {
  const daniel = hit('d', { name: 'Mt. Daniel' });
  const mahogany = hit('m', { name: 'Mahogany Mtn Trail' });
  it('are the same name spelled out, both ways', () => {
    for (const text of ['mt daniel', 'mount daniel', 'Mt. Daniel', 'mt daniel trail']) assert.equal(bestHit(text, [daniel]), daniel);
    assert.equal(bestHit('mahogany mountain', [mahogany]), mahogany);
    assert.equal(bestHit('mt si', [hit('s', { name: 'Mount Si' })])?.id, 's');
    assert.deepEqual(containing(['mahogany mountain'], [mahogany, daniel]), [mahogany]);
  });
});

describe('size words and notes', () => {
  const mi = (n: number) => Math.round(n * 1609.344);
  it('says what was asked in a hiker\'s words', () => {
    assert.deepEqual(sizeWords({ lengthM: { max: mi(5) } }), ['under 5 mi']);
    assert.deepEqual(sizeWords({ lengthM: { min: mi(4), max: mi(6) } }), ['4–6 mi']);
    assert.deepEqual(sizeWords({ gainM: { min: 610 } }), ['over 2,000 ft of climb']);
    assert.deepEqual(sizeWords({ gainM: { max: 100 } }), ['flat']);
    assert.deepEqual(sizeWords({ minutes: { min: 90, max: 150 } }), ['1.5–2.5 hr of hiking']);
    assert.deepEqual(sizeWords({ minutes: { max: 60 } }), ['under 60 min of hiking']);
    assert.deepEqual(sizeWords({ effort: 'easier' }), []);
  });
  it('a note above the list, honest about estimates', () => {
    assert.equal(sizeNote({ lengthM: { max: mi(5) }, effort: 'easier' }), 'Under 5 mi. Lengths and times are estimates.');
    assert.equal(sizeNote({ effort: 'moderate' }), 'Moderate.');
    assert.equal(sizeNote({ sort: 'longest' }), 'Longest first.');
    assert.equal(sizeNote({}), null);
    assert.ok(isGeneralNote(sizeNote({ lengthM: { max: 1000 } })!));
    assert.ok(isGeneralNote(SIZE_LATER_NOTE));
  });
  it('an empty area says what it looked for', () => {
    assert.equal(emptyNote({ effort: 'easier', lengthM: { max: mi(3) } }, null, mi(60)), 'No easier trails under 3 mi within 60 miles.');
  });
});
