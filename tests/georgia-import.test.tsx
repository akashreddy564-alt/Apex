import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
jest.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));
const mockFetch = jest.fn();
jest.mock('@/lib/catalogRemote', () => ({ fetchCatalogTrails: (ids: string[]) => mockFetch(ids) }));
const mockCalls: string[] = [];
jest.mock('@/lib/remoteSync', () => ({
  mapTrail: jest.requireActual('@/lib/remoteSync').mapTrail,
  holdPosts: async (ids: string[]) => void mockCalls.push(`hold ${ids.length}`),
  pushLog: async () => void mockCalls.push('log'),
  pushRankings: async (rows: unknown[]) => void mockCalls.push(`rank ${rows.length}`),
  pushPost: async () => void mockCalls.push('post'),
}));

/* eslint-disable import/first */
import GeorgiaScreen from '@/app/georgia';
import { GeorgiaCard } from '@/components/home/GeorgiaCard';
import { GEORGIA_IDS, georgiaFromUrl } from '@/lib/georgiaList';
import { overallByScore } from '@/lib/ranking';
import { mapTrail } from '@/lib/remoteSync';
import { useGeorgia } from '@/stores/georgiaStore';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';
/* eslint-enable import/first */

const { blood, raven, stone, yonah } = GEORGIA_IDS as Record<string, string>;
const base = useTrailCache.getState().trails;
const trail = (id: string, name: string) => ({ ...base[0]!, id, name, region: 'Georgia', source: 'catalog' as const });
const all = [trail(blood!, 'Blood'), trail(raven!, 'Raven'), trail(stone!, 'Stone'), trail(yonah!, 'Yonah')];
let tree: ReactTestRenderer;
const words = () => tree.root.findAllByType(Text).map((n) => [n.props.children].flat(3).filter((x) => x != null && typeof x !== 'object' && x !== false).join('')).join(' | ');
const press = async (label: string) =>
  act(async () => {
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!.props.onPress();
  });
const show = async (node: React.ReactElement) => act(async () => void (tree = create(node)));
const order = () => overallByScore(useRankingStore.getState().rankings).map((r) => r.trail_id);

afterEach(() => act(() => tree?.unmount()));
beforeEach(() => {
  jest.clearAllMocks();
  mockCalls.length = 0;
  mockParams = {};
  mockFetch.mockImplementation(async () => void useTrailCache.setState({ trails: [...base, ...all] }));
  useTrailCache.setState({ trails: base, logs: [] });
  useRankingStore.setState({ rankings: [], comparisons: [] });
  useGeorgia.setState({ list: georgiaFromUrl('apex://georgia?l=raven.blood.stone~yonah&t=' + 'a'.repeat(32)), claim: null });
});

it('keeps the page’s order, logs each hike once, and posts after the hikes are up', async () => {
  await show(<GeorgiaScreen />);
  expect(words()).toContain('Raven | Georgia');
  expect(words()).toContain('Rate 3 more');
  await press('Blood: Loved');
  // Raven is above Blood, so it's loved too.
  expect(words()).toContain('Rate 1 more');
  await press('Stone: Fine');
  await press('Add 4 hikes');
  expect(order()).toEqual([raven, blood, stone]);
  const logs = useTrailCache.getState().logs;
  expect(logs.map((l) => l.trail_id).sort()).toEqual([raven, blood, stone, yonah].sort());
  expect(logs.every((l) => l.date_unknown)).toBe(true);
  expect(mockCalls).toEqual(['hold 4', 'log', 'log', 'log', 'log', 'rank 3', 'post', 'post', 'post', 'post']);
  expect(useGeorgia.getState().list).toBeNull();
  expect(mockRouter.dismissTo).toHaveBeenCalledWith('/log?view=rankings');
});

it('never moves a hike you ranked yourself', async () => {
  const own = (id: string, position: string) => ({
    id, user_id: 'me', trail_id: id, hike_type: 'hike', bucket: 'loved' as const, position, comparison_count: 1, updated_at: '', score: 9, difficulty: 4,
  });
  useRankingStore.setState({ rankings: [own(stone!, 'a0'), own('other', 'a1')] });
  await show(<GeorgiaScreen />);
  expect(words()).toContain('One is already in your rankings');
  await press('Blood: Loved');
  await press('Add 3 hikes');
  expect(order()).toEqual([stone, 'other', raven, blood]);
  expect(useRankingStore.getState().getRanking(stone!)?.difficulty).toBe(4);
});

it('offline, says so, keeps the list and saves nothing', async () => {
  mockFetch.mockResolvedValue([]);
  await show(<GeorgiaScreen />);
  expect(words()).toContain('Couldn’t load your hikes');
  expect(useGeorgia.getState().list?.ranked).toHaveLength(3);
  expect(useTrailCache.getState().logs).toHaveLength(0);
});

it('Home holds the list until it’s added or dismissed', async () => {
  await show(<GeorgiaCard />);
  expect(words()).toContain('4 hikes, in the order you gave them.');
  await press('Dismiss your Georgia list');
  expect(tree.toJSON()).toBeNull();
});

it('reads only Georgia links', () => {
  expect(georgiaFromUrl('apex:///georgia?l=blood.raven')?.ranked).toEqual([blood, raven]);
  expect(georgiaFromUrl('apex://friend/x?l=blood.raven')).toBeNull();
  expect(georgiaFromUrl('apex://georgia')).toBeNull();
  expect(georgiaFromUrl('apex://georgia?l=%E0%A4%A')).toBeNull();
});

it('a catalog trail with a trailhead and no line opens; one with neither doesn’t', () => {
  const row = { id: 'x', name: 'Edge of the World', source: 'catalog', path: null };
  expect(mapTrail({ ...row, trailhead: { type: 'Point', coordinates: [-84.2, 34.4] } })?.path.coordinates).toEqual([]);
  expect(mapTrail(row)).toBeNull();
});
