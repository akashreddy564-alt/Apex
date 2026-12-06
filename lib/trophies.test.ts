import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { trophyCase, trophyLabel } from './trophies.ts';
import { parseChallengeKey } from './challenges.ts';

const hike = (iso: string, km: number, m: number) => ({ created_at: iso, recorded_path: {}, distance_km: km, elevation_gain_m: m });
const now = new Date(2026, 11, 20);

describe('trophyCase', () => {
  it('awards a finished, joined challenge and leaves the rest of the month locked', () => {
    const logs = Array.from({ length: 8 }, (_, i) => hike(`2026-12-${String(i + 1).padStart(2, '0')}T15:00:00`, 2, 100));
    const t = trophyCase(['2026-12:hikes'], logs, now);
    assert.equal(t[0]!.challenge.key, '2026-12:hikes');
    assert.equal(t[0]!.earned, true);
    assert.deepEqual(t.slice(1).map((x) => [x.challenge.metric, x.earned]), [['climb', false], ['distance', false]]);
  });
  it('needs you to have joined', () => {
    const logs = Array.from({ length: 8 }, (_, i) => hike(`2026-12-${String(i + 1).padStart(2, '0')}T15:00:00`, 2, 100));
    assert.ok(trophyCase([], logs, now).every((x) => !x.earned));
  });
  it('keeps last month’s trophy, newest first', () => {
    const logs = [hike('2026-11-05T15:00:00', 90, 10), hike('2026-12-05T15:00:00', 90, 10)];
    const t = trophyCase(['2026-11:distance', '2026-12:distance', 'junk'], logs, now).filter((x) => x.earned);
    assert.deepEqual(t.map((x) => x.challenge.key), ['2026-12:distance', '2026-11:distance']);
  });
});

it('labels the ribbon', () => assert.equal(trophyLabel(parseChallengeKey('2026-12:climb')!), "DEC '26"));
