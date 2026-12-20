import assert from 'node:assert/strict';
import { test } from 'node:test';

import { activityProps, clockText, MIN_UPDATE_MS, shouldPush } from './liveActivityPlan.ts';
import { sunsetAt } from './sun.ts';

const start = Date.UTC(2026, 10, 27, 15, 0, 0);
const t = (name: string) => ({ name, distanceM: null, gainM: null });
const hike = { startedAt: start, pausedAt: null, pausedMs: 0, distanceM: 3910.71, elevationGainM: 390 };

test('formats the clock like the recording screen', () => {
  assert.equal(clockText(0), '0:00');
  assert.equal(clockText(65), '1:05');
  assert.equal(clockText(3725), '1:02:05');
});

test('shows miles, climb in feet, and a clock that leaves out pauses', () => {
  const now = start + 3_600_000;
  const props = activityProps({ ...hike, pausedMs: 600_000 }, t('Raven Cliff Falls'), null, now);
  assert.equal(props.miles, '2.43');
  assert.equal(props.climbFt, '1,280');
  assert.equal(props.paused, false);
  assert.equal(props.clockText, '50:00');
  assert.equal(props.clockFrom, now - 3_000_000);
});

test('freezes while paused and shortens long trail names', () => {
  const now = start + 1_800_000;
  const props = activityProps({ ...hike, pausedAt: start + 1_200_000 }, t('A very long trail name that keeps going and going'), null, now);
  assert.equal(props.paused, true);
  assert.equal(props.clockText, '20:00');
  assert.equal(props.trail.length, 32);
  assert.equal(activityProps(hike, t('  '), null, now).trail, 'Hike');
});

test('pushes on start, pause and resume at once, numbers at most every 15 s', () => {
  const now = start + 60_000;
  const a = activityProps(hike, t('Mount Si'), null, now);
  assert.equal(shouldPush(null, a, 0, now), true);
  const moved = activityProps({ ...hike, distanceM: 4200 }, t('Mount Si'), null, now);
  assert.equal(shouldPush(a, moved, now - 5_000, now), false);
  assert.equal(shouldPush(a, moved, now - MIN_UPDATE_MS, now), true);
  assert.equal(shouldPush(a, a, now - 60_000, now), false, 'nothing changed');
  const paused = activityProps({ ...hike, pausedAt: now }, t('Mount Si'), null, now);
  assert.equal(shouldPush(a, paused, now - 1_000, now), true);
});

// Raven Cliff Falls: 8.7 km, 300 m of climb. Yosemite Valley for the sun.
const raven = { name: 'Raven Cliff Falls', distanceM: 8690, gainM: 300 };
const valley = { lat: 37.7456, lon: -119.5936 };
const sunset = Date.parse('2026-12-21T00:46:00Z');

test('progress along a known trail, capped at the end', () => {
  const now = start + 60_000;
  const p = activityProps({ ...hike, distanceM: 3400, elevationGainM: 120 }, raven, null, now);
  assert.equal(p.ofMiles, '5.4');
  assert.ok(Math.abs((p.progress ?? 0) - 0.391) < 0.001);
  assert.equal(p.climbLeftFt, '591');
  const past = activityProps({ ...hike, distanceM: 9000, elevationGainM: 350 }, raven, null, now);
  assert.equal(past.progress, 1);
  assert.equal(past.climbLeftFt, '0');
});

test('no bar without a trail length, no climb left without its gain', () => {
  const now = start + 60_000;
  const none = activityProps(hike, { name: 'Somewhere', distanceM: 0, gainM: null }, null, now);
  assert.equal(none.progress, null);
  assert.equal(none.ofMiles, null);
  assert.equal(none.climbLeftFt, null);
});

test('sunset shows only within 3 hours and never after it', () => {
  const at = (ms: number) => activityProps(hike, raven, valley, ms).sunsetAt;
  assert.equal(at(sunset - 4 * 3_600_000), null);
  const soon = at(sunset - 3_600_000);
  assert.ok(soon != null && Math.abs(soon - sunset) < 10 * 60_000);
  assert.equal(at(sunset + 60_000), null);
  assert.equal(activityProps(hike, raven, null, sunset - 3_600_000).sunsetAt, null);
});

test('pushes at once when the sunset line appears', () => {
  const exact = sunsetAt(valley.lat, valley.lon, new Date(sunset))!.getTime();
  const now = exact - 3 * 3_600_000 - 60_000;
  const before = activityProps(hike, raven, valley, now);
  const after = activityProps(hike, raven, valley, now + 120_000);
  assert.equal(before.sunsetAt, null);
  assert.notEqual(after.sunsetAt, null);
  assert.equal(shouldPush(before, after, now + 115_000, now + 120_000), true);
});
