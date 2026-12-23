import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { defaultMode, isParkNetwork, isPartLoop, paceSeconds, planTrail, timeLabel, trailNumbers } from './trailPlan.ts';

const MILE = 1.609344;
const FT = 3.28084;
type Plannable = Parameters<typeof planTrail>[0];

/** A one-way mapped line that climbs steadily, unless a profile is given. */
const line = (miles: number, gainFt: number, over: Partial<Plannable> = {}): Plannable => ({
  source: 'catalog',
  osm_ref: 'way/1',
  shape: null,
  distance_km: miles * MILE,
  elevation_gain_m: gainFt / FT,
  elevation_profile: [
    { distance_m: 0, elevation_m: 1000 },
    { distance_m: miles * MILE * 1000, elevation_m: 1000 + gainFt / FT },
  ],
  ...over,
});
const miles = (km: number) => Math.round((km / MILE) * 100) / 100;
const feet = (m: number | null) => Math.round((m ?? NaN) * FT);

describe('planTrail', () => {
  it('doubles a one-way line for there and back, and climbs only the uphill half', () => {
    const plan = planTrail(line(4.92, 2598))!; // Alum Cave
    assert.equal(plan.mode, 'round');
    assert.equal(miles(plan.distanceKm), 9.84);
    assert.equal(feet(plan.gainM), 2598);
    assert.equal(plan.shape, 'out-and-back');
    assert.equal(plan.rating!.label, 'Very strenuous');
  });

  it('counts the dips on the way in as climbs on the way back', () => {
    // Up 300, down 100, so the walk back climbs 100.
    const dip = line(2, 0, {
      elevation_gain_m: 300,
      elevation_profile: [
        { distance_m: 0, elevation_m: 0 },
        { distance_m: 2000, elevation_m: 300 },
        { distance_m: 3218, elevation_m: 200 },
      ],
    });
    assert.equal(planTrail(dip, 'round')!.gainM, 400);
    assert.equal(planTrail(dip, 'oneway')!.gainM, 300);
  });

  it('never climbs less than the rise from end to end', () => {
    const short = line(2, 1000, { elevation_gain_m: 100 });
    assert.equal(feet(planTrail(short, 'oneway')!.gainM), 1000);
    assert.equal(feet(planTrail(short, 'round')!.gainM), 1000);
  });

  it('mirrors the profile for the way back', () => {
    const { profile } = planTrail(line(1, 500))!;
    assert.equal(profile.length, 3);
    assert.equal(profile[2].elevation_m, profile[0].elevation_m);
    assert.equal(Math.round(profile[2].distance_m), Math.round(2 * MILE * 1000));
  });

  it('keeps Whitney there and back; only lines past a day hike start end to end', () => {
    assert.equal(defaultMode(line(10.57, 6398)), 'round');
    assert.equal(miles(planTrail(line(10.57, 6398))!.distanceKm), 21.14);
    assert.equal(defaultMode(line(40, 6000)), 'oneway');
  });

  it('leaves whole hikes alone: loops, curated out-and-backs and hikers’ own trails', () => {
    for (const over of [
      { shape: 'loop' as const },
      { shape: 'out-and-back' as const, osm_ref: null },
      { source: 'user' as const, osm_ref: null },
    ]) {
      const plan = planTrail(line(5.6, 1942, over), 'round')!;
      assert.equal(miles(plan.distanceKm), 5.6);
      assert.equal(feet(plan.gainM), 1942);
      assert.equal(plan.mode, null);
    }
  });

  it('has no numbers for a park’s network of paths, even one marked as a loop', () => {
    const park = line(0.72, 0, { osm_ref: 'park/way/9' });
    assert.equal(planTrail(park), null);
    assert.equal(planTrail({ ...park, shape: 'loop' }), null);
    assert.equal(isParkNetwork(park), true);
  });

  it('has no numbers when it can’t tell what was measured', () => {
    assert.equal(planTrail(line(3, 500, { osm_ref: null })), null);
    assert.equal(planTrail(line(3, 500, { osm_ref: undefined, source: undefined })), null);
    assert.equal(planTrail(line(3, 500, { distance_km: null })), null);
    assert.equal(planTrail(line(3, 500, { distance_km: 0 })), null);
  });

  it('shows length but no climb or rating when the way back can’t be worked out', () => {
    const plan = planTrail(line(3, 500, { elevation_profile: [] }), 'round')!;
    assert.equal(plan.gainM, null);
    assert.equal(plan.rating, null);
    assert.equal(plan.seconds, null);
  });
});

describe('time', () => {
  it('uses the Park Service’s average pace for the level', () => {
    assert.equal(paceSeconds(3 * MILE, 0), 2 * 3600);
    assert.equal(paceSeconds(6 * MILE, 4), 5 * 3600);
  });
  it('rounds, because it is an estimate', () => {
    assert.equal(timeLabel(47 * 60), '45m');
    assert.equal(timeLabel(3 * 60), '5m');
    assert.equal(timeLabel(4 * 3600 + 20 * 60), '4h 15m');
    assert.equal(timeLabel(5 * 3600 + 3 * 60), '5h');
    assert.equal(timeLabel(17.6 * 3600), '18h');
  });
});

describe('trailNumbers', () => {
  const own = { distanceKm: 2 * MILE, elevationGainM: 10 };
  it('takes length, climb and rating from the trail together, not from a short walk on it', () => {
    const n = trailNumbers(line(4.92, 2598), own)!;
    assert.equal(miles(n.distanceKm!), 9.84);
    assert.equal(n.rating!.label, 'Very strenuous');
    assert.equal(n.own, false);
  });
  it('uses your own hike for all three where the trail can’t be rated', () => {
    const park = line(0.72, 0, { osm_ref: 'park/way/9' });
    const n = trailNumbers(park, own)!;
    assert.equal(miles(n.distanceKm!), 2);
    assert.equal(n.rating!.label, 'Easiest');
    assert.equal(n.own, true);
    assert.equal(trailNumbers(park, null), null);
  });
});

describe('unmarked loops', () => {
  const at = (km: number) => [-84, 34 + km / 111.195];
  const level = [{ distance_m: 0, elevation_m: 300 }, { distance_m: 4000, elevation_m: 380 }, { distance_m: 8000, elevation_m: 304 }];
  const path = (gapKm: number) => ({ coordinates: [at(0), at(2), at(gapKm)] });
  const base = { distance_km: 8, elevation_gain_m: 90, elevation_profile: level };

  it('counts a line that ends where it began as one loop, not doubled', () => {
    const plan = planTrail(line(1, 0, { ...base, path: path(0.3) }))!;
    assert.equal(plan.distanceKm, 8);
    assert.equal(plan.gainM, 90);
    assert.equal(plan.shape, 'loop');
    assert.equal(plan.mode, null);
  });

  it('gives no numbers for a named loop with a piece missing', () => {
    const part = line(1, 0, { ...base, name: 'Lake Loop Trail', path: path(3) });
    assert.equal(isPartLoop(part), true);
    assert.equal(planTrail(part), null);
    // Nearly closed is close enough when it's called a loop.
    assert.equal(planTrail({ ...part, path: path(1.2) })!.shape, 'loop');
    assert.equal(planTrail({ ...part, name: 'Lake Trail', path: path(1.2) })!.mode, 'round');
  });

  it('still doubles steep switchbacks whose ends are close on the map', () => {
    const plan = planTrail(line(3, 2000, { path: path(0.3) }))!;
    assert.equal(plan.mode, 'round');
  });

  it('never treats a hiker’s own "loop" as part of one', () => {
    assert.equal(planTrail(line(3, 100, { source: 'user', name: 'Dog loop', path: path(2) }))!.mode, null);
  });
});
