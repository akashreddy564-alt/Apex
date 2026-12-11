import { applyFix, type LocationFix, type PersistedHike } from '@/lib/activeHike';

function hike(over: Partial<PersistedHike> = {}): PersistedHike {
  return {
    trailId: 't',
    startedAt: 0,
    notes: '',
    photos: [],
    points: [],
    pausedAt: null,
    pausedMs: 0,
    distanceM: 0,
    elevationGainM: 0,
    elevationLossM: 0,
    savedAt: 0,
    smoothedAltitude: null,
    gainBaseline: null,
    ...over,
  };
}

const fix = (latitude: number, timestamp: number, altitude: number | null = 100): LocationFix => ({
  latitude,
  longitude: -121.7,
  altitude,
  accuracy: 5,
  timestamp,
});

test('the stretch covered while paused is not counted on resume', () => {
  let h = hike();
  h = applyFix(h, fix(47.5, 1000));
  h = applyFix(h, fix(47.501, 2000));
  const before = h.distanceM;
  expect(before).toBeGreaterThan(100);
  // Paused, then resumed ~5 km north and 400 m higher.
  h = { ...h, resumeGap: true };
  h = applyFix(h, fix(47.546, 3000, 500));
  expect(h.distanceM).toBe(before);
  expect(h.elevationGainM).toBe(0);
  expect(h.resumeGap).toBe(false);
  expect(h.points).toHaveLength(3);
  // Walking on from there counts again.
  h = applyFix(h, fix(47.547, 4000, 500));
  expect(h.distanceM).toBeGreaterThan(before + 100);
});

test('late or repeated fixes are ignored', () => {
  let h = applyFix(hike(), fix(47.5, 2000));
  h = applyFix(h, fix(47.51, 1000));
  h = applyFix(h, fix(47.51, 2000));
  expect(h.points).toHaveLength(1);
  expect(h.distanceM).toBe(0);
});
