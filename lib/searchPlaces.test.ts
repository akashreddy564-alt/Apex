import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { choosePlace, foreignMatch, mapboxPlaces, outdoorPlaces, statePlace, type SearchPlace } from './searchPlaces.ts';

const feature = (name: string, code: string | null, lon: number, lat: number, country = 'US', id = `${name}-${code}`) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [lon, lat] },
  properties: {
    mapbox_id: id,
    name,
    context: { region: { region_code: code }, country: { country_code: country, name: country } },
  },
});

const town = (name: string, state: string, lon: number, lat: number): SearchPlace => ({
  id: `${name}-${state}`, name, label: `${name}, ${state}`, kind: 'town', state, point: [lon, lat], languages: 0,
});
const park = (name: string, state: string | null, lon: number, lat: number, languages: number): SearchPlace => ({
  id: `p-${name}`, name, label: state ? `${name}, ${state}` : name, kind: 'outdoors', state, point: [lon, lat], languages,
});

const denverCO = town('Denver', 'CO', -104.99, 39.74);
const denverNC = town('Denver', 'NC', -81.03, 35.53);
const denverPA = town('Denver', 'PA', -76.14, 40.23);
const atlanta: [number, number] = [-84.39, 33.75];
const chicago: [number, number] = [-87.63, 41.88];

describe('mapboxPlaces', () => {
  it('turns US towns into places', () => {
    const [p] = mapboxPlaces({ features: [feature('Boulder', 'CO', -105.27, 40.01)] });
    assert.deepEqual(p, {
      id: 'Boulder-CO', name: 'Boulder', label: 'Boulder, CO', kind: 'town', state: 'CO', point: [-105.27, 40.01], languages: 0,
    });
  });
  it('falls back to properties.coordinates', () => {
    const f = feature('Boulder', 'CO', 0, 0) as { geometry?: unknown; properties: Record<string, unknown> };
    delete f.geometry;
    f.properties.coordinates = { longitude: -105.27, latitude: 40.01 };
    assert.deepEqual(mapboxPlaces({ features: [f] })[0]?.point, [-105.27, 40.01]);
  });
  it('drops a Canadian result', () => {
    assert.deepEqual(mapboxPlaces({ features: [feature('Banff', 'AB', -115.57, 51.18, 'CA')] }), []);
  });
  it('has no point for null, boolean, empty or blank coordinates', () => {
    for (const bad of [null, true, [], '', '  ']) {
      const f = feature('Boulder', 'CO', 0, 0) as { geometry?: unknown; properties: Record<string, unknown> };
      f.geometry = { coordinates: [bad, bad] };
      f.properties.coordinates = { longitude: bad, latitude: bad };
      assert.equal(mapboxPlaces({ features: [f] })[0]?.point, null);
    }
  });
  it('gives [] for malformed JSON', () => {
    assert.deepEqual(mapboxPlaces(null), []);
    assert.deepEqual(mapboxPlaces('nope'), []);
    assert.deepEqual(mapboxPlaces({ features: 3 }), []);
    assert.deepEqual(mapboxPlaces({ features: [null, {}, { properties: {} }] }), []);
  });
});

describe('outdoorPlaces', () => {
  it('reads find_places rows, with numbers as strings', () => {
    const [p] = outdoorPlaces([
      { id: 7, name: 'Zion National Park', kind: 'park', state: 'UT', lon: '-113.02', lat: '37.3', languages: '20', away_m: '12' },
    ]);
    assert.deepEqual(p, {
      id: '7', name: 'Zion National Park', label: 'Zion National Park, UT', kind: 'outdoors', state: 'UT',
      point: [-113.02, 37.3], languages: 20,
    });
  });
  it('labels with just the name when there is no state', () => {
    const [p] = outdoorPlaces([{ id: 'a', name: 'Lake Tahoe', kind: 'lake', state: null, lon: -120, lat: 39, languages: 3 }]);
    assert.equal(p?.label, 'Lake Tahoe');
    assert.equal(p?.state, null);
  });
  it('has no point for null, boolean, empty or blank coordinates', () => {
    for (const bad of [null, true, [], '', '  ']) {
      const [p] = outdoorPlaces([{ id: 1, name: 'Lake', kind: 'lake', state: null, lon: bad, lat: bad, languages: 0 }]);
      assert.equal(p?.point, null);
    }
  });
  it('gives [] for junk', () => {
    assert.deepEqual(outdoorPlaces(null), []);
    assert.deepEqual(outdoorPlaces([null, { id: 1 }]), []);
  });
});

describe('statePlace', () => {
  it('names the state in full', () => {
    assert.deepEqual(statePlace('NM'), {
      id: 'state:NM', name: 'New Mexico', label: 'New Mexico', kind: 'state', state: 'NM', point: null, languages: 0,
    });
    assert.equal(statePlace('dc').name, 'District of Columbia');
  });
  it('returns an unknown code as its name', () => {
    assert.equal(statePlace('ZZ').name, 'ZZ');
  });
});

describe('foreignMatch', () => {
  const banff = { features: [feature('Banff', 'AB', -115.57, 51.18, 'CA')] };
  it('is true for an exact name outside the US', () => assert.equal(foreignMatch('banff', banff), true));
  it('is false for a US-only result', () => {
    assert.equal(foreignMatch('denver', { features: [feature('Denver', 'CO', -105, 39.7)] }), false);
  });
  it('is false when the US has an exact match too', () => {
    const both = { features: [...banff.features, feature('Banff', 'TX', -100, 30)] };
    assert.equal(foreignMatch('banff', both), false);
  });
  it('ignores a feature with no country code', () => {
    const f = feature('Banff', 'AB', -115.57, 51.18);
    delete (f.properties.context.country as { country_code?: string }).country_code;
    assert.equal(foreignMatch('banff', { features: [f] }), false);
  });
  it('is false for a non-exact foreign name and for junk', () => {
    assert.equal(foreignMatch('ban', banff), false);
    assert.equal(foreignMatch('banff', null), false);
  });
});

describe('choosePlace', () => {
  it('reads "denali" as the national park and preserve', () => {
    const denali = park('Denali National Park and Preserve', 'AK', -151.19, 63.33, 40);
    const r = choosePlace('denali', null, [denali], null);
    assert.equal(r.place, denali);
    assert.deepEqual(r.suggestions, []);
    assert.equal(choosePlace('Denali National Park', null, [denali], null).place, denali);
  });
  it("takes Mapbox's first choice with no location", () => {
    const r = choosePlace('denver', null, [denverCO, denverNC, denverPA], null);
    assert.equal(r.place, denverCO);
    assert.deepEqual(r.also, [denverNC, denverPA]);
  });
  it('narrows to the state', () => {
    assert.equal(choosePlace('denver', 'PA', [denverCO, denverNC, denverPA], null).place, denverPA);
  });
  it('sends matches elsewhere to suggestions when the state has none', () => {
    const r = choosePlace('denver', 'TX', [denverCO, denverNC], null);
    assert.equal(r.place, null);
    assert.deepEqual(r.suggestions, [denverCO, denverNC]);
  });
  it('prefers the nearest within 100 miles', () => {
    const ohio = town('Athens', 'OH', -82.1, 39.33);
    const georgia = town('Athens', 'GA', -83.38, 33.96);
    assert.equal(choosePlace('athens', null, [ohio, georgia], atlanta).place, georgia);
  });
  it('ignores places farther than 100 miles', () => {
    const r = choosePlace('denver', null, [denverCO, denverNC], atlanta);
    assert.equal(r.place, denverCO);
  });
  it('picks a well-known park over a small town', () => {
    const zionIL = town('Zion', 'IL', -87.83, 42.44);
    const zion = park('Zion National Park', 'UT', -113.02, 37.3, 20);
    const r = choosePlace('zion', null, [zionIL, zion], null);
    assert.equal(r.place, zion);
    assert.deepEqual(r.also, [zionIL]);
  });
  it('picks the town near the hiker over the park', () => {
    const zionIL = town('Zion', 'IL', -87.83, 42.44);
    const zion = park('Zion National Park', 'UT', -113.02, 37.3, 20);
    const r = choosePlace('zion', null, [zion, zionIL], chicago);
    assert.equal(r.place, zionIL);
    assert.deepEqual(r.also, [zion]);
  });
  it('takes the first town when no park is well known', () => {
    const id = town('Twin Falls', 'ID', -114.46, 42.56);
    const wa = park('Twin Falls', 'WA', -121.7, 47.6, 7);
    assert.equal(choosePlace('twin falls', null, [wa, id], null).place, id);
  });
  it('takes the first outdoor place when there is no town', () => {
    const a = park('Echo Lake', 'CA', -120, 38.8, 2);
    const b = park('Echo Lake', 'CO', -105.6, 39.6, 4);
    assert.equal(choosePlace('echo lake', null, [a, b], null).place, a);
  });
  it('suggests names that start with the typed text', () => {
    const r = choosePlace('denv', null, [denverCO], null);
    assert.equal(r.place, null);
    assert.deepEqual(r.suggestions, [denverCO]);
  });
  it('fills suggestions even when a place is chosen, at most 5', () => {
    const more = ['Denison', 'Denton', 'Dentsville', 'Denmark', 'Denham', 'Dennis'].map((n) => town(n, 'TX', -97, 33));
    const r = choosePlace('den', null, [town('Den', 'WA', -120, 47), ...more], null);
    assert.equal(r.place?.name, 'Den');
    assert.equal(r.suggestions.length, 5);
  });
  it('never gives more than 3 in also', () => {
    const many = ['AL', 'GA', 'IA', 'KY', 'MO'].map((s, i) => town('Athens', s, -90 + i * 5, 35));
    const r = choosePlace('athens', null, many, null);
    assert.equal(r.also.length, 3);
    assert.ok(!r.also.includes(r.place!));
  });
  it('collapses same name and state within 5 miles, keeping the town and the higher languages', () => {
    const o = park('Zion', 'UT', -113.0, 37.2, 12);
    const t = town('Zion', 'UT', -113.01, 37.21);
    const r = choosePlace('zion', null, [o, t], null);
    assert.equal(r.place?.kind, 'town');
    assert.equal(r.place?.languages, 12);
    assert.deepEqual(r.also, []);
  });
  it('never shows one label twice: two links that read the same can’t be told apart', () => {
    const id = town('Twin Falls', 'ID', -114.46, 42.56);
    const waterfall = park('Twin Falls', 'ID', -114.357, 42.5892, 7);
    const wa = park('Twin Falls', 'WA', -121.7, 47.6, 7);
    const wa2 = park('Twin Falls', 'WA', -120.1, 46.1, 1);
    const r = choosePlace('twin falls', null, [id, waterfall, wa, wa2], null);
    assert.equal(r.place, id);
    assert.deepEqual(r.also, [wa]);
    assert.deepEqual(choosePlace('twin', null, [id, waterfall, wa, wa2], null).suggestions, [id, wa]);
    assert.deepEqual(choosePlace('twin falls', 'OR', [wa, wa2], null).suggestions, [wa]);
  });
  it('with no town and nothing well known, takes the place beside the trail of that name', () => {
    const ca = park('Emerald Lake', 'CA', -119.6, 37.6, 3);
    const co = park('Emerald Lake', 'CO', -105.668, 40.31, 2);
    const trailhead: [number, number] = [-105.645, 40.312];
    assert.equal(choosePlace('emerald lake', null, [ca, co], null, trailhead).place, co);
    assert.equal(choosePlace('emerald lake', null, [ca, co], null).place, ca);
    // That trail is at another Emerald Lake, so none of these is guessed.
    const none = choosePlace('emerald lake', null, [ca, co], null, [-80, 30]);
    assert.deepEqual([none.place, none.also, none.suggestions], [null, [], [ca, co]]);
    const resort = town('Emerald Lake', 'TX', -97, 33);
    assert.equal(choosePlace('emerald lake', null, [resort, ca, co], null, trailhead).place, resort);
  });
  it('matches without accents, periods or apostrophes, both ways', () => {
    const canon = town('Cañon City', 'CO', -105.24, 38.44);
    const stl = town('St. Louis', 'MO', -90.2, 38.63);
    const cda = town("Coeur d'Alene", 'ID', -116.78, 47.68);
    assert.equal(choosePlace('canon city', null, [canon], null).place, canon);
    assert.equal(choosePlace('st louis', null, [stl], null).place, stl);
    assert.equal(choosePlace('st. louis', null, [stl], null).place, stl);
    assert.equal(choosePlace('coeur dalene', null, [cda], null).place, cda);
    assert.equal(choosePlace('cañon city', null, [town('Canon City', 'CO', -105.24, 38.44)], null).place?.name, 'Canon City');
  });
  it('ignores a trailing National Park or State Park, and nothing else', () => {
    const zion = park('Zion National Park', 'UT', -113.02, 37.3, 20);
    assert.equal(choosePlace('zion', null, [zion], null).place, zion);
    assert.equal(choosePlace('zion national park', null, [zion], null).place, zion);
    const forest = park('Cleveland National Forest', 'CA', -117, 33, 5);
    const r = choosePlace('cleveland', null, [forest], null);
    assert.equal(r.place, null);
    assert.deepEqual(r.suggestions, [forest]);
  });
  it('treats a town and a peak with the same name like any pair', () => {
    const t = town('Mount Washington', 'KY', -85.55, 38.05);
    const peak = park('Mount Washington', 'NH', -71.3, 44.27, 15);
    assert.equal(choosePlace('mount washington', null, [t, peak], null).place, peak);
    assert.equal(choosePlace('mount washington', null, [t, peak], [-85.7, 38.25]).place, t);
  });
  it('returns nothing for empty or blank typed text', () => {
    for (const t of ['', '   ']) {
      assert.deepEqual(choosePlace(t, null, [denverCO], null), { place: null, also: [], suggestions: [] });
    }
  });
  it('can choose a state place', () => {
    const nm = statePlace('NM');
    assert.equal(choosePlace('new mexico', null, [nm], null).place, nm);
  });
});

describe('mt and mtn', () => {
  const si = park('Mount Si', 'WA', -121.74, 47.51, 9);
  const pisgah = park('Mt. Pisgah State Park', 'PA', -76.7, 41.8, 2);
  it('match Mount and Mountain, both ways', () => {
    assert.equal(choosePlace('mt si', null, [si], null).place, si);
    assert.equal(choosePlace('Mt. Si', null, [si], null).place, si);
    assert.equal(choosePlace('mount pisgah', null, [pisgah], null).place, pisgah);
    assert.equal(choosePlace('stone mtn', 'GA', [town('Stone Mountain', 'GA', -84.17, 33.81)], null).place?.label, 'Stone Mountain, GA');
  });
  it('a half-typed name is still suggested', () => {
    assert.deepEqual(choosePlace('mt pis', null, [pisgah], null).suggestions, [pisgah]);
  });
  it('a last mt is Montana, not Rocky Mount', () => {
    const rocky = town('Rocky Mount', 'NC', -77.79, 35.94);
    assert.equal(choosePlace('rocky mt', null, [rocky], null).place, null);
  });
});
