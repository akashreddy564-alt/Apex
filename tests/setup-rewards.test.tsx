import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: mockNavigate }), useFocusEffect: () => undefined }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));
jest.mock('@/hooks/useProfile', () => ({ useMyProfile: () => ({ session: null, profile: null, loading: false }) }));
const mockPosition = jest.fn();
const mockFetch = jest.fn();
jest.mock('@/lib/catalogRemote', () => ({
  knownPosition: () => mockPosition(),
  fetchCatalogTrails: (ids: string[]) => mockFetch(ids),
  ensureTrail: async () => null,
}));
const mockNear = jest.fn();
const mockPermission = jest.fn();
jest.mock('expo-location', () => ({ getForegroundPermissionsAsync: () => mockPermission() }));
jest.mock('@/lib/trailSearch', () => ({ trailsNear: (...args: unknown[]) => mockNear(...args) }));

/* eslint-disable import/first */
import { SavedTrails } from '@/components/home/SavedTrails';
import { TrailsStep } from '@/components/opening/TrailsStep';
import { HomeTour } from '@/components/tour/HomeTour';
import { findSetupTrails, popularFind } from '@/lib/setupNear';
import { useRankingStore } from '@/stores/rankingStore';
import { useSavedTrails } from '@/stores/savedTrailsStore';
import { useTrailCache } from '@/stores/trailCache';
import { useTour } from '@/stores/tourStore';
/* eslint-enable import/first */

const base = useTrailCache.getState().trails;
const line = (id: string, over: object = {}) => ({
  ...base[0]!, id, name: `Trail ${id}`, region: 'Evergreen, CO', source: 'catalog', shape: null, osm_ref: 'way/1',
  distance_km: 3, elevation_gain_m: 200,
  elevation_profile: [{ distance_m: 0, elevation_m: 2000 }, { distance_m: 3000, elevation_m: 2200 }],
  path: { type: 'LineString', coordinates: [[-105, 39.7], [-105.02, 39.71], [-105.03, 39.72]] },
  ...over,
});
const hit = (id: string, awayM: number, at = Number(awayM) / 50_000) => ({ id, name: `Trail ${id}`, region: '', tag: null, wellKnown: false, point: [-105 - at, 39.7], awayM });
const words = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((n) => [n.props.children].flat(3).filter((x) => typeof x === 'string').join('')).join(' | ');
const press = (tree: ReactTestRenderer, label: string) =>
  act(() => { tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!.props.onPress(); });
let tree: ReactTestRenderer;
const show = (node: React.ReactElement) => act(() => void (tree = create(node)));

beforeEach(() => {
  jest.clearAllMocks();
  mockFetch.mockResolvedValue([]);
  mockPermission.mockResolvedValue({ granted: false });
  useTrailCache.setState({ trails: base, logs: [] });
  useRankingStore.setState({ rankings: [] });
  useSavedTrails.setState({ saved: [] });
});

describe('findSetupTrails', () => {
  it('without a location, shows bundled trails and never says they are near', async () => {
    mockPosition.mockResolvedValue(null);
    const find = await findSetupTrails(['Lakes'], 'short');
    expect(find.kind).toBe('popular');
    expect(find.trails).toHaveLength(3);
    expect(find.trails.every((t) => t.awayM === null)).toBe(true);
    expect(mockNear).not.toHaveBeenCalled();
  });

  it('asks for the things picked, at the length picked, and leaves out trails without a length we trust', async () => {
    mockPosition.mockResolvedValue([-105, 39.7]);
    mockNear.mockResolvedValue({ state: 'ok', hits: [hit('park', 1000), hit('a', 5000), hit('b', 9000), hit('c', 20_000)] });
    mockFetch.mockImplementation(async () => {
      useTrailCache.setState({ trails: [...base, line('park', { osm_ref: 'park/way/9' }), line('a'), line('b'), line('c')] as never });
      return [];
    });
    const find = await findSetupTrails(['Lakes'], 'short');
    expect(mockNear.mock.calls[0]![1].filters).toEqual({ feature: 'lake', lengthM: { min: 0, max: expect.closeTo(8046.7, 0) } });
    expect(find.kind).toBe('fits');
    expect(find.trails.map((t) => t.trail.id)).toEqual(['a', 'b', 'c']);
  });

  it('falls back to the bundled trails when the whole trails can’t be loaded', async () => {
    mockPosition.mockResolvedValue([-105, 39.7]);
    mockNear.mockResolvedValue({ state: 'ok', hits: [hit('a', 5000)] });
    expect((await findSetupTrails([], null)).kind).toBe('popular');
  });
});

it('only asks for location when it isn’t allowed', async () => {
  const shown = async () => {
    const find = await findSetupTrails(['Lakes'], 'short');
    show(<TrailsStep find={find} />);
    return words(tree);
  };
  mockPosition.mockResolvedValue(null);
  expect(await shown()).toContain('Allow location any time');
  // Allowed, no fix in time.
  mockPermission.mockResolvedValue({ granted: true });
  expect(await shown()).toContain('Couldn’t load trails near you');
  // Allowed, but the trails can't be loaded.
  mockPosition.mockResolvedValue([-105, 39.7]);
  mockNear.mockResolvedValue({ state: 'ok', hits: [hit('a', 5000)] });
  const lost = await shown();
  expect(lost).toContain('Couldn’t load trails near you');
  expect(lost).not.toContain('Allow location');
});

it('saves a trail from setup, marks it as such, and it can be taken back', () => {
  const find = popularFind('short');
  const { id, name } = find.trails[0]!.trail;
  show(<TrailsStep find={find} />);
  expect(words(tree)).toContain('Popular on Apex');
  press(tree, `Save ${name}`);
  expect(useSavedTrails.getState().saved).toEqual([expect.objectContaining({ trailId: id, from: 'setup' })]);
  expect(words(tree)).toContain('no rush');
  press(tree, `Remove ${name} from saved`);
  expect(useSavedTrails.getState().saved).toEqual([]);
});

it('Home shows a saved trail until it’s hiked, and nothing without one', () => {
  show(<SavedTrails />);
  expect(tree.toJSON()).toBeNull();
  const trail = base[0]!;
  act(() => { useSavedTrails.getState().toggle({ trailId: trail.id, name: trail.name, region: trail.region }); });
  expect(words(tree)).toContain(trail.name);
  act(() => { useTrailCache.setState({ logs: [{ id: 'l', trail_id: trail.id } as never] }); });
  expect(tree.toJSON()).toBeNull();
});

it('the tour ends on finding friends, with a way out', () => {
  const rect = { x: 10, y: 10, width: 50, height: 50 };
  for (const [button, friends] of [['Find friends', true], ['Not now', false]] as const) {
    jest.clearAllMocks();
    const done = jest.fn();
    show(<HomeTour onDone={done} />);
    act(() => (['week', 'slider', 'social'] as const).forEach((key) => useTour.getState().setRect(key, rect)));
    press(tree, 'Next');
    press(tree, 'Next');
    press(tree, button);
    expect(done).toHaveBeenCalledTimes(1);
    expect(mockPush.mock.calls).toEqual(friends ? [['/add-friends']] : []);
    act(() => tree.unmount());
  }
});
