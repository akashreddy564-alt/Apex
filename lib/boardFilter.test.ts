import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { boardArgs, fits, narrow, placeAmongAlike, placeLine, type BoardWants } from './boardFilter.ts';
import { difficultyRating } from './trailDifficulty.ts';

type Row = { name: string; km: number; gain: number };
const { trails, cases } = JSON.parse(readFileSync(new URL('./fixtures/board-filters.json', import.meta.url), 'utf8')) as {
  trails: Row[]; cases: { wants: BoardWants; args: object; first: [string, number, number, number] | null }[];
};
const size = (r: Row) => ({ distanceKm: r.km, level: difficultyRating(r.km, r.gain)?.level ?? null });

for (const c of cases) {
  test(`filter ${JSON.stringify(c.wants)}, as the database does it`, () => {
    assert.deepEqual(boardArgs(c.wants), c.args);
    const got = narrow(trails, size, c.wants)[0];
    assert.deepEqual(got ? [got.row.name, got.place, got.total, got.overall] : null, c.first);
  });
}

test('the line under a filtered hike', () => {
  assert.equal(placeLine(2, 14, { level: '1', band: null }), '#2 of 14 moderate hikes');
  assert.equal(placeLine(1, 1, { level: 'none', band: 2 }), '#1 of 1 unrated hike in this range');
});

test('a hike nobody can size is never put in a distance, and only in Not rated', () => {
  const lost = { distanceKm: null, level: null };
  assert.equal(fits(lost, { level: null, band: 0 }), false);
  assert.equal(fits(lost, { level: 'none', band: null }), true);
  assert.equal(fits(lost, { level: '0', band: null }), false);
});

test('a place among hikes as hard, only when it says something', () => {
  const at = (name: string) => placeAmongAlike(trails, (r) => size(r).level, (r) => r.name === name);
  assert.deepEqual([at('Trail 22')?.place, at('Trail 22')?.total, at('Trail 22')?.level], [2, 4, 1]);
  assert.equal(at('Not ranked'), null);
  assert.equal(placeAmongAlike(trails.slice(0, 5), (r) => size(r).level, (r) => r.name === 'Trail 01'), null, 'all alike: the same as the overall place');
  assert.equal(placeAmongAlike(trails.slice(0, 22), (r) => size(r).level, (r) => r.name === 'Trail 21'), null, 'only two alike');
});
