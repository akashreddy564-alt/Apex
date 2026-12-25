import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { appleDirections, googleDirections, placeName } from './directions.ts';

const trail = (name: string, region = 'Roswell, GA', source: 'catalog' | 'user' = 'catalog') => ({ name, region, source });

describe('placeName', () => {
  it('is the trail and its town', () => {
    assert.equal(placeName(trail('Vickery Creek Trail')), 'Vickery Creek Trail, Roswell, GA');
    assert.equal(placeName(trail('Mist Trail #12 (Lower)', 'Yosemite Valley, CA')), 'Mist Trail, Yosemite Valley, CA');
    assert.equal(placeName(trail('Angels Landing', 'Zion')), 'Angels Landing, Zion');
    assert.equal(placeName(trail('CRNRA - Jones Bridge Unit', 'Johns Creek, GA')), 'Chattahoochee River National Recreation Area Jones Bridge Unit, Johns Creek, GA');
  });
  it('is nothing for a name many trails share, a hiker’s own trail, or one without a place', () => {
    for (const name of ['Blue Trail', 'East Ridge Loop', 'Nature Trail', 'Trail 12', 'Connecting Trail', '#401']) assert.equal(placeName(trail(name)), null, name);
    assert.equal(placeName(trail('Vickery Creek Trail', 'Roswell, GA', 'user')), null);
    assert.equal(placeName(trail('Angels Landing', '')), null);
  });
});

describe('links', () => {
  const point = { lat: 37.26, lon: -113 };
  it('Apple gets the exact trailhead', () => {
    assert.equal(appleDirections(point), 'https://maps.apple.com/?daddr=37.260000,-113.000000&dirflg=d');
  });
  it('Google gets the name, or the point', () => {
    assert.equal(googleDirections('Vickery Creek Trail, Roswell, GA'), 'https://www.google.com/maps/dir/?api=1&destination=Vickery%20Creek%20Trail%2C%20Roswell%2C%20GA&travelmode=driving');
    assert.match(googleDirections(point), /destination=37\.260000%2C-113\.000000&/);
  });
});
