import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { planTrail, type PlannableTrail } from './trailPlan.ts';

// The same file is run through the database's copy of these rules, in
// supabase/tests/boards_test.sql. If one changes, both must.
type Case = {
  case: string; name: string; source: 'catalog' | 'user'; osm_ref: string | null; shape: PlannableTrail['shape'];
  km: number | null; gain: number | null; ends: [number, number] | null; gap: number;
  want: [number, number | null, number | null, string | null] | null;
};
const { trails } = JSON.parse(readFileSync(new URL('./fixtures/whole-hikes.json', import.meta.url), 'utf8')) as { trails: Case[] };

for (const c of trails) {
  test(`whole hike: ${c.case}`, () => {
    const plan = planTrail({
      name: c.name, source: c.source, osm_ref: c.osm_ref, shape: c.shape, distance_km: c.km, elevation_gain_m: c.gain,
      path: { coordinates: [[-83.9, 34.7], [-83.9, 34.7 + c.gap]] },
      elevation_profile: c.ends ? c.ends.map((elevation_m, i) => ({ distance_m: i * (c.km ?? 0) * 1000, elevation_m })) : [],
    });
    const got = plan && [plan.distanceKm, plan.gainM, plan.rating?.level ?? null, plan.shape];
    assert.deepEqual(got, c.want);
  });
}
