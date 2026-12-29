import assert from 'node:assert/strict';
import { test } from 'node:test';

import { journalYears, lifetimeTotals, newestHikes } from './hikeJournal.ts';
import { patchHill, patchTone, PATCH_NO_PLACE, PLAIN_HILL } from './trailPatch.ts';
import { TOP_THREE_GAP, TOP_THREE_TITLE, topThreeHeights } from './topThreeFit.ts';

const log = (id: string, created_at: string, more = {}) => ({ id, created_at, ...more });

test('hikes group by year, newest first, undated ones last', () => {
  const years = journalYears([
    log('a', '2025-05-18T12:00:00Z'),
    log('none', '2026-12-29T12:00:00Z', { date_unknown: true }),
    log('b', '2026-10-17T12:00:00Z'),
    log('c', '2026-12-28T12:00:00Z'),
  ]);
  assert.deepEqual(years.map((y) => [y.year, y.logs.map((l) => l.id)]), [
    [2026, ['c', 'b']],
    [2025, ['a']],
    [null, ['none']],
  ]);
});

test('a limit lists the newest hikes but keeps each year’s full count', () => {
  const logs = [1, 2, 3].map((d) => log(`n${d}`, `2026-06-0${d}T12:00:00Z`)).concat(log('old', '2024-06-01T12:00:00Z'));
  assert.deepEqual(journalYears(logs, 2), [{ year: 2026, count: 3, logs: [logs[2], logs[1]] }]);
  assert.equal(journalYears(logs, 4).length, 2);
});

test('the newest hikes lead, and an undated one only fills a spare place', () => {
  const logs = [log('none', '2026-12-29T12:00:00Z', { date_unknown: true }), log('a', '2025-05-18T12:00:00Z'), log('b', '2026-10-17T12:00:00Z')];
  assert.deepEqual(newestHikes(logs, 2).map((l) => l.id), ['b', 'a']);
  assert.deepEqual(newestHikes(logs, 5).map((l) => l.id), ['b', 'a', 'none']);
});

test('totals add up only what was logged', () => {
  assert.deepEqual(
    lifetimeTotals([
      log('a', '', { distance_km: 9, elevation_gain_m: 592 }),
      log('b', '', { distance_km: null }),
      log('c', '', { distance_km: 1.5, elevation_gain_m: 8 }),
    ]),
    { hikes: 3, distanceKm: 10.5, gainM: 600 },
  );
});

test('trails in one state share a patch color, and no place has its own', () => {
  assert.equal(patchTone('Zion, UT'), patchTone('Arches, UT'));
  assert.equal(patchTone(null), PATCH_NO_PLACE);
  assert.equal(patchTone(' '), PATCH_NO_PLACE);
});

test('the hill follows the profile, and falls back when there is none', () => {
  const profile = [0, 500, 1000].map((distance_m, i) => ({ distance_m, elevation_m: [100, 400, 100][i]! }));
  assert.equal(patchHill(profile), 'M12 92L14.0 74.0L50.0 38.0L86.0 74.0L88 92Z');
  assert.equal(patchHill([]), PLAIN_HILL);
  assert.equal(patchHill(profile.map((p) => ({ ...p, elevation_m: 5 }))), PLAIN_HILL);
});

test('the top three fill the room they get, within limits', () => {
  for (const room of [280, 320, 360]) {
    const { first, rest } = topThreeHeights(room);
    assert.ok(TOP_THREE_TITLE + first + TOP_THREE_GAP + rest <= room, `fits ${room}`);
    assert.ok(first > rest);
  }
  assert.deepEqual(topThreeHeights(100), { first: 108, rest: 84 });
  assert.deepEqual(topThreeHeights(900), { first: 196, rest: 122 });
});
