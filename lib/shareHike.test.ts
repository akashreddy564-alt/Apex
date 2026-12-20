import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { climbComparison, fallbackRidge, formatPosterDuration, posterFacts, ridgeHeights } from './shareHike.ts';

const trail = { name: 'Angels Landing', region: 'Zion, UT' };

describe('poster facts', () => {
  it('leads with your climb, then distance, time and streak', () => {
    const facts = posterFacts(
      { created_at: '2026-12-20T15:00:00', elevation_gain_m: 453.5, distance_km: 8.69, duration_seconds: 15120 },
      trail,
      4,
    );
    assert.equal(facts.title, 'ANGELS LANDING');
    assert.equal(facts.eyebrow, 'DEC 20 · ZION, UT');
    assert.deepEqual(facts.hero, { value: '1,488 FT', label: 'climbed' });
    assert.equal(facts.tagline, 'more than the Empire State Building');
    assert.deepEqual(facts.stats, [
      { label: 'DISTANCE', value: '5.4 mi' },
      { label: 'TIME', value: '4h 12m' },
      { label: 'STREAK', value: '4 weeks', tone: 'streak' },
    ]);
  });

  it('with no climb, leads with distance; never invents one', () => {
    const facts = posterFacts({ created_at: '2026-12-20T15:00:00', distance_km: 3.2, duration_seconds: 3600 }, trail, 1);
    assert.equal(facts.hero.value, '2.0 MI');
    assert.equal(facts.tagline, null);
    assert.deepEqual(facts.stats, [{ label: 'TIME', value: '1h' }]);
  });

  it('drops the day for an undated hike and the place when there is none', () => {
    const facts = posterFacts({ created_at: '2026-12-20T15:00:00', date_unknown: true, duration_seconds: 600 }, { name: 'Loop' }, 0);
    assert.equal(facts.eyebrow, null);
    assert.equal(facts.hero.value, '10M');
  });
});

describe('climb comparison', () => {
  it('names the tallest landmark you out-climbed', () => {
    assert.equal(climbComparison(50), null);
    assert.equal(climbComparison(331), 'more than the Eiffel Tower');
    assert.equal(climbComparison(1700), '2 times the Burj Khalifa, stacked');
  });

  it('formats durations', () => {
    assert.equal(formatPosterDuration(45 * 60), '45m');
    assert.equal(formatPosterDuration(2 * 3600 + 5 * 60), '2h 5m');
  });
});

describe('ridge heights', () => {
  it('uses the recording heights, scaled 0 to 1', () => {
    const coords = [0, 10, 40, 100, 60].map((z, i) => [i * 0.001, 0, z]);
    const h = ridgeHeights({ created_at: '', recorded_path: { coordinates: coords } }, trail, 9)!;
    assert.equal(h.length, 9);
    assert.ok(Math.max(...h) <= 1 && Math.min(...h) >= 0);
    assert.ok(h[6]! > h[1]!);
  });

  it('falls back to the trail profile, then to null when flat', () => {
    const profile = [0, 1, 2].map((i) => ({ distance_m: i * 100, elevation_m: 1000 + i * 50 }));
    assert.ok(ridgeHeights({ created_at: '' }, { ...trail, elevation_profile: profile }));
    const flat = [0, 1].map((i) => ({ distance_m: i, elevation_m: 1000 }));
    assert.equal(ridgeHeights({ created_at: '' }, { ...trail, elevation_profile: flat }), null);
    assert.equal(fallbackRidge(10).length, 10);
  });
});
