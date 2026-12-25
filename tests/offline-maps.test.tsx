import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { Trail } from '@/types/trail';

const mockDownload = jest.fn();
const mockDelete = jest.fn();
let mockFiles = true;
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/lib/offlineMapFiles', () => ({
  canSaveMaps: true,
  SaveStopped: class extends Error {},
  downloadMap: (...args: unknown[]) => mockDownload(...args),
  deleteMap: (id: string) => mockDelete(id),
  deleteAllMaps: () => mockDelete('all'),
  hasMap: () => mockFiles,
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/hooks/useTrailSights', () => ({ useTrailSights: () => ({ data: [] }) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { TrailActions } from '@/components/trail/TrailActions';
import { keepOfflineTrails, useHasOfflineMap, useOfflineMaps } from '@/stores/offlineMapsStore';
import { useSavedTrails } from '@/stores/savedTrailsStore';
import { useTrailCache } from '@/stores/trailCache';

const trail = {
  id: 'far-trail', name: 'Test Ridge', region: 'Lone Pine, CA', source: 'catalog', osm_ref: 'way/1', distance_km: 2.2, elevation_gain_m: 400, peak_elevation_m: 1400,
  path: { type: 'LineString', coordinates: [[-118, 36], [-118, 36.02]] },
  elevation_profile: [], avg_moving_time_seconds: null, created_at: '', updated_at: '',
} as unknown as Trail;

let tree: ReactTestRenderer;
const draw = () => act(() => void (tree = create(<TrailActions trail={trail} />)));
const press = (label: string) => act(async () => tree.root.find((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function').props.onPress());
const words = () => tree.root.findAllByType(Text).map((n) => [n.props.children].flat(5).join('')).join(' | ');

beforeEach(() => {
  mockDownload.mockReset();
  mockDelete.mockReset();
  mockFiles = true;
  useOfflineMaps.setState({ maps: [], saving: {} });
  useSavedTrails.setState({ saved: [] });
});
afterEach(() => act(() => tree?.unmount()));

it('saves a trail for later, and takes it off again', async () => {
  draw();
  await press('Save Test Ridge for later');
  expect(useSavedTrails.getState().saved).toEqual([expect.objectContaining({ trailId: 'far-trail', name: 'Test Ridge' })]);
  await press('Remove Test Ridge from saved');
  expect(useSavedTrails.getState().saved).toEqual([]);
});

it('shows how far along the map is, then that it is saved', async () => {
  let finish!: (bytes: number) => void;
  mockDownload.mockImplementation((_id, _path, onProgress) => {
    onProgress(25, 100);
    return new Promise((done) => (finish = done));
  });
  draw();
  await press('Save the map for no signal');
  expect(words()).toMatch(/25%/);
  await act(async () => finish(2_400_000));
  expect(words()).toMatch(/Offline(?! map)/);
  expect(useOfflineMaps.getState().maps[0]).toMatchObject({ trailId: 'far-trail', bytes: 2_400_000 });
});

it('a tap while saving stops it, and nothing is kept', async () => {
  let fail!: (error: Error) => void;
  let stopped!: () => boolean;
  mockDownload.mockImplementation((_id, _path, onProgress, isStopped) => {
    stopped = isStopped;
    onProgress(1, 10);
    return new Promise((_, reject) => (fail = reject));
  });
  draw();
  await press('Save the map for no signal');
  await press('Saving the map, 10 percent. Tap to stop');
  expect(stopped()).toBe(true);
  await act(async () => fail(new Error('gone')));
  expect(useOfflineMaps.getState()).toMatchObject({ maps: [], saving: {} });
  expect(mockDelete).toHaveBeenCalledWith('far-trail');
});

it('a failed save says so and can be tried again', async () => {
  mockDownload.mockRejectedValueOnce(new Error('no signal')).mockResolvedValueOnce(1_000_000);
  draw();
  await press('Save the map for no signal');
  expect(words()).toMatch(/Try again/);
  await press('Couldn’t save the map. Try again');
  expect(useOfflineMaps.getState().maps).toHaveLength(1);
});

it('puts a trail with a saved map back in the trail list after a restart', async () => {
  useOfflineMaps.setState({ maps: [{ trailId: trail.id, trail, bytes: 1, savedAt: '' }] });
  await act(async () => {
    await Promise.all([useOfflineMaps.persist.rehydrate(), useTrailCache.persist.rehydrate()]);
  });
  useOfflineMaps.setState({ maps: [{ trailId: trail.id, trail, bytes: 1, savedAt: '' }] });
  expect(useTrailCache.getState().getTrail(trail.id)).toBeUndefined();
  keepOfflineTrails()();
  expect(useTrailCache.getState().getTrail(trail.id)?.name).toBe('Test Ridge');
});

it('keeps no copy of another hiker’s own trail, and forgets everything with the account', async () => {
  const theirs = { ...trail, id: 'theirs', source: 'user' } as Trail;
  await useOfflineMaps.getState().save(theirs);
  expect(mockDownload).not.toHaveBeenCalled();
  useOfflineMaps.setState({ maps: [{ trailId: 'theirs', trail: theirs, bytes: 1, savedAt: '' }] });
  keepOfflineTrails()();
  expect(useTrailCache.getState().getTrail('theirs')).toBeUndefined();
  useOfflineMaps.getState().clearAll();
  expect(useOfflineMaps.getState().maps).toEqual([]);
  expect(mockDelete).toHaveBeenCalledWith('all');
});

it('a map whose files are gone does not count', () => {
  const seen: boolean[] = [];
  const Probe = () => {
    seen.push(useHasOfflineMap(trail.id));
    return null;
  };
  mockFiles = false;
  useOfflineMaps.setState({ maps: [{ trailId: trail.id, trail, bytes: 1, savedAt: '' }] });
  act(() => void (tree = create(<Probe />)));
  expect(seen.at(-1)).toBe(false);
});

it('a map that came down for a hike goes with the hike, unless the hiker saves it', async () => {
  mockDownload.mockResolvedValue(1_000);
  const { save, dropHikeMaps } = useOfflineMaps.getState();
  await act(() => save(trail, true));
  expect(useOfflineMaps.getState().maps[0]).toMatchObject({ trailId: 'far-trail', forHike: true });
  // Not shown as saved: the hiker never asked for it.
  draw();
  expect(words()).toMatch(/Offline map/);
  act(() => dropHikeMaps());
  expect(useOfflineMaps.getState().maps).toEqual([]);
  expect(mockDelete).toHaveBeenCalledWith('far-trail');

  await act(() => save(trail, true));
  await press('Save the map for no signal');
  act(() => dropHikeMaps());
  expect(useOfflineMaps.getState().maps).toHaveLength(1);
  // Starting that hike again neither downloads it twice nor takes it over.
  await act(() => save(trail, true));
  act(() => dropHikeMaps());
  expect(useOfflineMaps.getState().maps).toHaveLength(1);
  expect(mockDownload).toHaveBeenCalledTimes(2);
});

it('stops a map still coming down when the hike ends', async () => {
  mockDownload.mockImplementation((_id, _path, onProgress) => {
    onProgress(1, 100);
    return new Promise(() => undefined);
  });
  await act(async () => void useOfflineMaps.getState().save(trail, true));
  act(() => useOfflineMaps.getState().dropHikeMaps());
  expect(useOfflineMaps.getState().saving).toEqual({});
  expect(mockDelete).toHaveBeenCalledWith('far-trail');
});

it('never takes over a map the hiker saved, even when a hike has to fetch it again', async () => {
  mockDownload.mockResolvedValue(1_000);
  const { save, dropHikeMaps } = useOfflineMaps.getState();
  await act(() => save(trail));
  // The files went missing, so the hike downloads them again.
  mockFiles = false;
  await act(() => save(trail, true));
  expect(mockDownload).toHaveBeenCalledTimes(2);
  mockFiles = true;
  act(() => dropHikeMaps());
  expect(useOfflineMaps.getState().maps).toMatchObject([{ trailId: 'far-trail', forHike: false }]);
});

it('keeps a map saved by hand that turns up while the hike’s copy is still coming down', async () => {
  let finish!: (bytes: number) => void;
  mockDownload.mockImplementation(() => new Promise((done) => (finish = done)));
  const { save, dropHikeMaps } = useOfflineMaps.getState();
  let saving!: Promise<void>;
  await act(async () => {
    saving = save(trail, true);
  });
  act(() => void useOfflineMaps.setState({ maps: [{ trailId: 'far-trail', trail, bytes: 5, savedAt: '' }] }));
  await act(async () => {
    finish(1_000);
    await saving;
  });
  act(() => dropHikeMaps());
  expect(useOfflineMaps.getState().maps).toHaveLength(1);
});

it('tapping Offline map while the hike’s copy comes down keeps it', async () => {
  let finish!: (bytes: number) => void;
  mockDownload.mockImplementation(() => new Promise((done) => (finish = done)));
  draw();
  let saving!: Promise<void>;
  await act(async () => {
    saving = useOfflineMaps.getState().save(trail, true);
  });
  // Not the hiker's doing, so no progress shown for it.
  expect(words()).toMatch(/Offline map/);
  await press('Save the map for no signal');
  await act(async () => {
    finish(1_000);
    await saving;
  });
  act(() => useOfflineMaps.getState().dropHikeMaps());
  expect(useOfflineMaps.getState().maps).toMatchObject([{ forHike: false }]);
});
