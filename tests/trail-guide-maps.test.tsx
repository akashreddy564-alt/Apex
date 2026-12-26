import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { PersistedHike } from '@/lib/activeHike';
import type { Trail } from '@/types/trail';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/lib/offlineMapFiles', () => ({ canSaveMaps: true, SaveStopped: class extends Error {}, downloadMap: jest.fn(), deleteMap: jest.fn(), deleteAllMaps: jest.fn(), hasMap: () => true }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/hooks/useTrailSights', () => ({ useTrailSights: () => ({ data: [] }) }));
jest.mock('@/lib/trailGuideRunner', () => ({ currentGuide: () => null, subscribeGuide: () => () => {}, startGuide: jest.fn(), stopGuide: jest.fn() }));

import { useTrailGuide } from '@/hooks/useTrailGuide';
import { parseSettings } from '@/lib/appearance';
import { startGuide } from '@/lib/trailGuideRunner';
import { useOfflineMaps } from '@/stores/offlineMapsStore';
import { useSettings } from '@/stores/settingsStore';

const trail = {
  id: 'far-trail', name: 'Test Ridge', region: 'Lone Pine, CA', source: 'catalog', osm_ref: 'way/1', distance_km: 2.2, elevation_gain_m: 400, peak_elevation_m: 1400,
  path: { type: 'LineString', coordinates: [[-118, 36], [-118, 36.02]] },
  elevation_profile: [], avg_moving_time_seconds: null, created_at: '', updated_at: '',
} as unknown as Trail;
const hike = { trailId: 'far-trail', startedAt: 1, points: [] } as unknown as PersistedHike;

function Hook({ session }: { session: PersistedHike | null }) {
  useTrailGuide(session, true, session ? trail : null);
  return null;
}

const save = jest.fn(() => Promise.resolve());
const drop = jest.fn();
let read = true;
let finishReading: () => void = () => {};
let tree: ReactTestRenderer;
const open = (session: PersistedHike | null) => act(() => void (tree = create(<Hook session={session} />)));

beforeEach(() => {
  jest.useFakeTimers();
  save.mockClear();
  drop.mockClear();
  read = true;
  jest.mocked(startGuide).mockClear();
  void useSettings.setState({ trailGuide: true });
  useOfflineMaps.setState({ save, dropHikeMaps: drop });
  jest.spyOn(useOfflineMaps.persist, 'hasHydrated').mockImplementation(() => read);
  jest.spyOn(useOfflineMaps.persist, 'onFinishHydration').mockImplementation((done) => {
    finishReading = () => done(useOfflineMaps.getState());
    return () => {};
  });
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

it.each([['in the middle of a hike', hike, save], ['with no hike', null, drop]])('opened %s, waits until the saved maps are read', (_when, session, call) => {
  read = false;
  open(session);
  expect(save).not.toHaveBeenCalled();
  expect(drop).not.toHaveBeenCalled();
  read = true;
  act(() => finishReading());
  expect(call).toHaveBeenCalledTimes(1);
  expect(session ? drop : save).not.toHaveBeenCalled();
});

it('tries for the map again while recording, and stops when the hike ends', () => {
  open(hike);
  expect(save).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledWith(trail, true);
  expect(startGuide).toHaveBeenCalled();
  act(() => void jest.advanceTimersByTime(2 * 60_000));
  expect(save).toHaveBeenCalledTimes(2);
  act(() => tree.update(<Hook session={null} />));
  expect(drop).toHaveBeenCalledTimes(1);
  act(() => void jest.advanceTimersByTime(10 * 60_000));
  expect(save).toHaveBeenCalledTimes(2);
});

it('does nothing on a hike while the guide is off, as it is by default', () => {
  void useSettings.setState({ trailGuide: parseSettings(undefined).trailGuide });
  open(hike);
  act(() => void jest.advanceTimersByTime(10 * 60_000));
  expect(startGuide).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
});
