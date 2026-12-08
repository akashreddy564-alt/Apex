import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cleanPlace, formatPlace, lacksPlace, PLACE_MAX, placeHits } from './placeLabel.ts';
import { USER_TRAIL_REGION } from './userTrail.ts';

describe('formatPlace', () => {
  it('abbreviates a US state', () => {
    assert.equal(formatPlace({ city: 'North Bend', region: 'Washington', isoCountryCode: 'US' }), 'North Bend, WA');
  });
  it('keeps a state that is already short', () => {
    assert.equal(formatPlace({ city: 'Boulder', region: 'CO', isoCountryCode: 'US' }), 'Boulder, CO');
  });
  it('keeps the region spelled out outside the US', () => {
    assert.equal(formatPlace({ city: 'Banff', region: 'Alberta', isoCountryCode: 'CA' }), 'Banff, Alberta');
  });
  it('falls back to the country when there is no region abroad', () => {
    assert.equal(formatPlace({ city: 'Reykjavík', country: 'Iceland', isoCountryCode: 'IS' }), 'Reykjavík, Iceland');
  });
  it('falls back to the county when there is no city', () => {
    assert.equal(formatPlace({ subregion: 'King County', region: 'Washington', isoCountryCode: 'US' }), 'King County, WA');
  });
  it('shows just the state when that is all there is', () => {
    assert.equal(formatPlace({ region: 'Utah', isoCountryCode: 'US' }), 'UT');
  });
  it('does not repeat a city-state', () => {
    assert.equal(formatPlace({ city: 'Singapore', region: 'Singapore', isoCountryCode: 'SG' }), 'Singapore');
  });
  it('is null when offline or empty', () => {
    assert.equal(formatPlace(null), null);
    assert.equal(formatPlace(undefined), null);
    assert.equal(formatPlace({}), null);
    assert.equal(formatPlace({ city: '  ', region: '' }), null);
  });
});

describe('cleanPlace', () => {
  it('trims typed text', () => {
    assert.equal(cleanPlace('  North Bend,  WA '), 'North Bend, WA');
  });
  it('is null when blank', () => {
    assert.equal(cleanPlace('   '), null);
  });
  it('caps the length', () => {
    assert.equal(cleanPlace('x'.repeat(80))!.length, PLACE_MAX);
  });
});

describe('lacksPlace', () => {
  it('is true for the stand-in and blanks', () => {
    assert.equal(lacksPlace({ region: USER_TRAIL_REGION }), true);
    assert.equal(lacksPlace({ region: '' }), true);
  });
  it('is false once there is a place', () => {
    assert.equal(lacksPlace({ region: 'North Bend, WA' }), false);
  });
});

describe('placeHits', () => {
  const feature = (name: string, region: string, code: string, country: string, cc: string) => ({
    id: `${name}-${code}`,
    properties: {
      name,
      place_formatted: `${region}, ${country}`,
      context: { region: { name: region, region_code: code }, country: { name: country, country_code: cc } },
    },
  });
  it('labels US towns with the state code and others with the region', () => {
    const hits = placeHits({
      features: [
        feature('North Bend', 'Washington', 'WA', 'United States', 'us'),
        feature('Banff', 'Alberta', 'AB', 'Canada', 'ca'),
      ],
    });
    assert.deepEqual(
      hits.map((h) => [h.label, h.detail]),
      [
        ['North Bend, WA', 'Washington, United States'],
        ['Banff, Alberta', 'Alberta, Canada'],
      ],
    );
  });
  it('drops repeats and nameless rows', () => {
    const hits = placeHits({
      features: [
        feature('Portland', 'Oregon', 'OR', 'United States', 'us'),
        feature('Portland', 'Oregon', 'OR', 'United States', 'us'),
        { properties: {} },
      ],
    });
    assert.deepEqual(hits.map((h) => h.label), ['Portland, OR']);
  });
  it('is empty for a bad response', () => {
    assert.deepEqual(placeHits(null), []);
    assert.deepEqual(placeHits({ message: 'Not Authorized' }), []);
  });
});
