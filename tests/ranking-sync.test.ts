import AsyncStorage from '@react-native-async-storage/async-storage';

import type { HikeLog, TrailRanking } from '@/types/trail';

const UID = '11111111-1111-4111-8111-111111111111';
const BAMBOO = '22222222-2222-4222-8222-222222222222';
const ANGELS = '33333333-3333-4333-8333-333333333333';
const LOG = '44444444-4444-4444-8444-444444444444';
const RANK = '55555555-5555-4555-8555-555555555555';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

/** What the server holds, and every write the app makes to it. */
const mockServer: {
  tables: Record<string, unknown[]>;
  deletes: { table: string; trails: string[] }[];
  upserts: { table: string; rows: unknown }[];
} = { tables: {}, deletes: [], upserts: [] };

jest.mock('@/lib/supabase', () => {
  const from = (table: string) => {
    let deleting = false;
    let trails: string[] = [];
    const query = {
      select: () => query,
      eq: () => query,
      in: (_column: string, ids: string[]) => {
        trails = ids;
        return query;
      },
      delete: () => {
        deleting = true;
        return query;
      },
      upsert: (rows: unknown) => {
        mockServer.upserts.push({ table, rows });
        return Promise.resolve({ error: null });
      },
      then: (resolve: (value: unknown) => void) => {
        if (deleting) mockServer.deletes.push({ table, trails });
        resolve({ data: deleting ? null : (mockServer.tables[table] ?? []), error: null });
      },
    };
    return query;
  };
  return {
    supabase: {
      from,
      rpc: () => Promise.resolve({ data: [], error: null }),
      auth: {
        getSession: () =>
          Promise.resolve({ data: { session: { user: { id: '11111111-1111-4111-8111-111111111111' } } } }),
      },
    },
  };
});

// eslint-disable-next-line import/first
import { deleteLog, pullRemote } from '@/lib/remoteSync';
// eslint-disable-next-line import/first
import { useRankingStore } from '@/stores/rankingStore';
// eslint-disable-next-line import/first
import { useTrailCache } from '@/stores/trailCache';

const ranking = (trail_id: string, id = RANK, position = 'a0'): TrailRanking => ({
  id,
  user_id: UID,
  trail_id,
  hike_type: 'hike',
  bucket: 'loved',
  position,
  comparison_count: 2,
  score: 8.5,
  updated_at: '2026-12-08T21:57:10Z',
  difficulty: 3,
});
const log = (trail_id: string, id = LOG): HikeLog => ({
  id,
  user_id: UID,
  trail_id,
  duration_seconds: 0,
  photos: [],
  notes: null,
  recorded_path: null,
  created_at: '2025-01-01T17:00:00Z',
  distance_km: null,
});

const rankedTrails = () => useRankingStore.getState().rankings.map((row) => row.trail_id);
const sentRankings = () =>
  mockServer.upserts.filter((u) => u.table === 'trail_rankings').flatMap((u) => u.rows as { trail_id: string }[]);
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(async () => {
  await AsyncStorage.clear();
  mockServer.tables = {};
  mockServer.deletes = [];
  mockServer.upserts = [];
  useTrailCache.setState({ trails: [], logs: [] });
  useRankingStore.setState({ rankings: [], comparisons: [] });
});

it('keeps a ranking whose hike is still waiting to upload from another phone', async () => {
  mockServer.tables = { trail_rankings: [ranking(BAMBOO)], hike_logs_api: [] };
  await pullRemote();
  await settle();
  expect(mockServer.deletes).toEqual([]);
  expect(rankedTrails()).toEqual([BAMBOO]);
});

it('sends back a synced ranking the server lost while its hike is still there', async () => {
  useTrailCache.setState({ logs: [log(BAMBOO)] });
  useRankingStore.setState({ rankings: [ranking(BAMBOO)] });
  mockServer.tables = { trail_rankings: [], hike_logs_api: [log(BAMBOO)] };
  await pullRemote();
  await settle();
  expect(sentRankings()).toEqual([
    expect.objectContaining({ id: RANK, trail_id: BAMBOO, bucket: 'loved', difficulty: 3 }),
  ]);
});

it('does not bring back a ranking whose hike was deleted on another phone', async () => {
  useTrailCache.setState({ logs: [log(BAMBOO)] });
  useRankingStore.setState({ rankings: [ranking(BAMBOO)] });
  await pullRemote();
  await settle();
  expect(sentRankings()).toEqual([]);
});

it('drops a ranking left here with no hike and nothing on the server', async () => {
  useRankingStore.setState({ rankings: [ranking(BAMBOO)] });
  await pullRemote();
  await settle();
  expect(rankedTrails()).toEqual([]);
});

it('deleting a last hike removes only that trail’s ranking', async () => {
  const angelsRank = '66666666-6666-4666-8666-666666666666';
  const angelsLog = '77777777-7777-4777-8777-777777777777';
  // Bamboo's hike hasn't reached this phone; Angels' is the one being deleted.
  useTrailCache.setState({ logs: [log(ANGELS, angelsLog)] });
  useRankingStore.setState({ rankings: [ranking(BAMBOO), ranking(ANGELS, angelsRank, 'a1')] });
  await deleteLog(angelsLog);
  await settle();
  expect(mockServer.deletes.filter((d) => d.table === 'trail_rankings')).toEqual([
    { table: 'trail_rankings', trails: [ANGELS] },
  ]);
  expect(rankedTrails()).toEqual([BAMBOO]);

  // A pull that still sees the old rows doesn't bring the deleted one back.
  mockServer.tables = {
    trail_rankings: [ranking(BAMBOO), ranking(ANGELS, angelsRank, 'a1')],
    hike_logs_api: [log(ANGELS, angelsLog)],
  };
  await pullRemote();
  await settle();
  expect(rankedTrails()).toEqual([BAMBOO]);
});
