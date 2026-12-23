import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { trailHeadline } from './trailHeadline.ts';

const line = (km: number, gain: number, osm_ref = 'way/1') => ({
  source: 'catalog' as const,
  osm_ref,
  shape: null,
  distance_km: km,
  elevation_gain_m: gain,
  elevation_profile: [
    { distance_m: 0, elevation_m: 0 },
    { distance_m: km * 1000, elevation_m: gain },
  ],
});
const mine = { distanceKm: 3.2, gainM: 20, seconds: 3000 };
const hikers = { hikers: 6, distanceKm: 5, gainM: 40, seconds: 4000 };

describe('trailHeadline', () => {
  it('keeps the trail’s own rating even after you walk a short piece of it', () => {
    const h = trailHeadline(line(8, 800), undefined, hikers, mine);
    assert.equal(h.source, 'trail');
    assert.equal(h.distanceKm, 16);
    assert.equal(h.rating!.label, 'Very strenuous');
  });

  it('uses hikers, then you, for a park, and hides the one path’s profile', () => {
    const park = line(1.1, 0, 'park/way/2');
    assert.equal(trailHeadline(park, undefined, hikers, mine).source, 'hikers');
    const yours = trailHeadline(park, undefined, null, mine);
    assert.equal(yours.source, 'yours');
    assert.equal(yours.distanceKm, 3.2);
    const none = trailHeadline(park, undefined, null, null);
    assert.equal(none.source, 'none');
    assert.equal(none.rating, null);
    assert.deepEqual(none.profile, []);
    assert.match(none.note!, /several paths/);
  });

  it('says so when a short trail is steep', () => {
    // Dark Hollow Falls-like: 1.4 mi there and back, 440 ft.
    assert.equal(trailHeadline(line(1.127, 134), undefined, null, null).steep, true);
    assert.equal(trailHeadline(line(1.127, 134), 'oneway', null, null).steep, true);
    assert.equal(trailHeadline(line(2, 20), undefined, null, null).steep, false);
  });

  it('explains a trail too long for a day', () => {
    assert.match(trailHeadline(line(60, 900), undefined, null, null).note!, /Most people hike only part/);
    assert.match(trailHeadline(line(5, 100), 'oneway', null, null).note!, /lower end/);
  });
});
