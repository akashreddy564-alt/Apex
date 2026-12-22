import AsyncStorage from '@react-native-async-storage/async-storage';

import type { HikeLog } from '@/types/trail';

const ME = '11111111-1111-4111-8111-111111111111';
const LOG = '44444444-4444-4444-8444-444444444444';
const TRAIL = '22222222-2222-4222-8222-222222222222';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

/** A server whose route column is 2D, like production's: altitude is refused. */
const mockWrites: { table: string; row: Record<string, unknown> }[] = [];
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => ({
      upsert: (row: Record<string, unknown>) => {
        const wkt = String(row.recorded_path ?? '');
        const has3d = /\((?:.*, )?-?[\d.]+ -?[\d.]+ -?[\d.]+/.test(wkt);
        if (table === 'hike_logs' && has3d) {
          return Promise.resolve({ error: { message: 'Geometry has Z dimension but column does not' } });
        }
        mockWrites.push({ table, row });
        return Promise.resolve({ error: null });
      },
    }),
    auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: '11111111-1111-4111-8111-111111111111' } } } }) },
  },
}));

/* eslint-disable import/first */
import { holdPosts, onPosted, postHeldHikes, pushPost } from '@/lib/remoteSync';
import { useTrailCache } from '@/stores/trailCache';
/* eslint-enable import/first */

const log: HikeLog = {
  id: LOG, user_id: 'me', trail_id: TRAIL, duration_seconds: 600, photos: [], notes: null,
  recorded_path: { type: 'LineString', coordinates: [[-84.07, 34.05, 312.4], [-84.071, 34.051, 313]] },
  created_at: '2026-12-21T22:48:38.000Z',
};

beforeEach(async () => {
  mockWrites.length = 0;
  await AsyncStorage.clear();
  useTrailCache.setState({ logs: [log], trails: [] });
});

it('sends a GPS hike with altitude, then its feed post', async () => {
  const posted = jest.fn();
  const off = onPosted(posted);
  await pushPost(LOG);
  off();
  expect(mockWrites.map((w) => w.table)).toEqual(['hike_logs', 'posts']);
  expect(posted).toHaveBeenCalledTimes(1);
});

it('posts a hike whose ranking was cut off by closing the app', async () => {
  // Written by an earlier run, so this run isn't still ranking it.
  await AsyncStorage.setItem('apex-held-posts', JSON.stringify([{ id: LOG, uid: ME }]));
  await postHeldHikes();
  expect(mockWrites.map((w) => w.table)).toContain('posts');
  expect(JSON.parse((await AsyncStorage.getItem('apex-held-posts')) ?? '[]')).toEqual([]);
});

it('never posts another account’s held hike', async () => {
  const other = JSON.stringify([{ id: LOG, uid: '99999999-9999-4999-8999-999999999999' }, { id: LOG, uid: null }]);
  await AsyncStorage.setItem('apex-held-posts', other);
  await postHeldHikes();
  expect(mockWrites).toEqual([]);
  expect(await AsyncStorage.getItem('apex-held-posts')).toBe(other);
});

it('leaves a hike alone while its ranking step is still open', async () => {
  await holdPosts([LOG]);
  await postHeldHikes();
  expect(mockWrites).toEqual([]);
  expect(JSON.parse((await AsyncStorage.getItem('apex-held-posts')) ?? '[]')).toEqual([{ id: LOG, uid: ME }]);
});

it('leaves an upload queued by another account for them', async () => {
  // It stays queued, so its retry timer would keep the run open.
  jest.useFakeTimers();
  await jest.isolateModulesAsync(async () => {
    const storage = require('@react-native-async-storage/async-storage');
    await storage.setItem('apex-sync-outbox', JSON.stringify([
      { kind: 'post', id: LOG, attempts: 0, uid: '99999999-9999-4999-8999-999999999999' },
    ]));
    require('@/stores/trailCache').useTrailCache.setState({ logs: [log], trails: [] });
    await require('@/lib/remoteSync').flushOutbox();
    expect(JSON.parse(await storage.getItem('apex-sync-outbox'))).toHaveLength(1);
  });
  jest.useRealTimers();
  expect(mockWrites).toEqual([]);
});

it('sends one queued by this account', async () => {
  await jest.isolateModulesAsync(async () => {
    const storage = require('@react-native-async-storage/async-storage');
    await storage.setItem('apex-sync-outbox', JSON.stringify([{ kind: 'post', id: LOG, attempts: 0, uid: ME }]));
    require('@/stores/trailCache').useTrailCache.setState({ logs: [log], trails: [] });
    await require('@/lib/remoteSync').flushOutbox();
  });
  expect(mockWrites.map((w) => w.table)).toEqual(['hike_logs', 'posts']);
});

it('sends one an older version queued, like a hike already stuck on a phone', async () => {
  await jest.isolateModulesAsync(async () => {
    const storage = require('@react-native-async-storage/async-storage');
    // Another account claimed this phone first; the stuck hike still has to go up.
    await storage.setItem('apex-local-owner', '99999999-9999-4999-8999-999999999999');
    await storage.setItem('apex-sync-outbox', JSON.stringify([{ kind: 'post', id: LOG, attempts: 185 }]));
    require('@/stores/trailCache').useTrailCache.setState({ logs: [log], trails: [] });
    await require('@/lib/remoteSync').flushOutbox();
  });
  expect(mockWrites.map((w) => w.table)).toEqual(['hike_logs', 'posts']);
});
