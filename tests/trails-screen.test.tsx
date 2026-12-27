import { onlineManager } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AccessibilityInfo, AppState, Linking, ScrollView, StyleSheet, Text, TextInput } from 'react-native';

import type { SearchOptions, SearchResult } from '@/lib/trailSearch';
import type { SearchPlace } from '@/lib/searchPlaces';
import type { NearMix, TrailHit } from '@/lib/trailSearchRules';
import type { Trail } from '@/types/trail';

const mockPush = jest.fn();
let mockFocus = () => {};
let mockParams: Record<string, string | string[]> = {};
const mockListeners: Record<string, (e: unknown) => void> = {};
const mockNavigation = {
  addListener: (name: string, run: (e: unknown) => void) => {
    mockListeners[name] = run;
    return () => delete mockListeners[name];
  },
};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => mockParams,
  useNavigation: () => mockNavigation,
  useFocusEffect: (run: () => void) => {
    mockFocus = run;
    jest.requireActual<typeof import('react')>('react').useEffect(run, [run]);
  },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));
// The results map is a web page in a native view; without a Mapbox token it isn't offered anyway.
jest.mock('@/components/flyover/FlyoverView', () => ({ FlyoverView: () => null }));

// As iOS answers: one question, and after "Don't Allow" it can't be asked again.
const NOT_ASKED = { status: 'undetermined', granted: false, canAskAgain: true };
const DENIED = { status: 'denied', granted: false, canAskAgain: false };
const GRANTED = { status: 'granted', granted: true, canAskAgain: true };
let mockPermission = NOT_ASKED;
let mockAnswer = DENIED;
const mockRequest = jest.fn(async () => {
  if (mockPermission.canAskAgain) mockPermission = mockAnswer;
  return mockPermission;
});
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: async () => mockPermission,
  requestForegroundPermissionsAsync: () => mockRequest(),
}));

const mockPosition = jest.fn();
const mockEnsure = jest.fn();
jest.mock('@/lib/catalogRemote', () => ({ knownPosition: () => mockPosition(), ensureTrail: (id: string) => mockEnsure(id) }));

const mockRun = jest.fn<Promise<SearchResult>, [string, SearchOptions]>();
/** The trails worth the drive; a test that needs close ones gives both. */
const mockNear = jest.fn<Promise<TrailHit[] | NearMix>, [[number, number]]>();
jest.mock('@/lib/trailSearch', () => ({
  runSearch: (text: string, options: SearchOptions) => mockRun(text, options),
  // A rejected mock is a call that failed.
  trailsMix: (point: [number, number]) =>
    mockNear(point).then(
      (found) => ({ ...(Array.isArray(found) ? { close: [], drive: found } : found), state: 'ok' }),
      () => ({ close: [], drive: [], state: 'failed' }),
    ),
}));

/* eslint-disable import/first */
import TrailsScreen from '@/app/trails';
import { CATALOG_TRAILS } from '@/lib/catalog';
import { persistOptions, queryClient } from '@/lib/queryClient';
import { useRecentSearches } from '@/stores/recentSearchStore';
import { useSearchMap } from '@/stores/searchMapStore';
import { useTrailCache } from '@/stores/trailCache';
/* eslint-enable import/first */

const HERE: [number, number] = [-104.98765, 39.71234];
const EMPTY: SearchResult = {
  status: 'ready', place: null, nearMe: false, also: [], suggestions: [], preview: null,
  yours: [], best: null, known: [], more: [], mixed: false, named: [], notes: [], asked: {}, areaDown: false,
};
const result = (over: Partial<SearchResult> = {}): SearchResult => ({ ...EMPTY, ...over });
const hit = (id: string, over: Partial<TrailHit> = {}): TrailHit => ({
  id, name: `Trail ${id}`, region: 'Morrison, CO', tag: null, wellKnown: false, point: null, awayM: 22_531, ...over,
});
const place = (name: string, state: string, over: Partial<SearchPlace> = {}): SearchPlace => ({
  id: `${name}-${state}`, name, label: `${name}, ${state}`, kind: 'town', state, point: [-104.99, 39.74], languages: 0, ...over,
});
const DENVER = place('Denver', 'CO');
const AMES = place('Ames', 'IA');
const denver = result({
  place: DENVER,
  also: [place('Denver', 'NC'), place('Denver', 'PA')],
  known: [hit('k1', { name: 'Mount Morrison Trail', tag: 'summit', wellKnown: true })],
  more: [hit('m1')],
  named: [hit('n1', { name: 'Denver Fork' })],
});
const userTrail = (id: string, name: string): Trail => ({
  id, name, region: 'Golden, CO', distance_km: 99, elevation_gain_m: null, peak_elevation_m: null,
  path: { type: 'LineString', coordinates: [] }, elevation_profile: [], avg_moving_time_seconds: null,
  created_at: '', updated_at: '', source: 'user',
});

// One test that runs out of time breaks all that follow, so a busy computer gets longer.
jest.setTimeout(30_000);

let tree: ReactTestRenderer;
const pause = (ms: number) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
/** Updates show when each `act` ends, so what they start needs another one or two. */
const wait = async (ms: number) => {
  await pause(ms);
  await pause(5);
  await pause(5);
};
async function open(params: typeof mockParams = {}) {
  mockParams = params;
  await act(async () => void (tree = create(<TrailsScreen />)));
  await wait(20);
}
const flat = (node: unknown): string => [node].flat(Infinity).map((n) => (n && typeof n === 'object' ? flat((n as { props?: { children?: unknown } }).props?.children) : (n ?? '') === false ? '' : String(n ?? ''))).join('');
const words = () => tree.root.findAllByType(Text).map((n) => flat(n.props.children));
const all = () => words().join(' | ');
const at = (text: string) => words().indexOf(text);
const headers = () => tree.root.findAll((n) => n.type === Text && n.props.accessibilityRole === 'header').map((n) => flat(n.props.children));
const button = (label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const press = async (label: string) => {
  const found = button(label);
  if (!found) throw new Error(`No button "${label}" in: ${all()}`);
  await act(async () => void found.props.onPress({}));
  await wait(10);
};
const selected = (label: string) => button(label)?.props.accessibilityState?.selected;
const field = () => tree.root.findByType(TextInput);
const type = (text: string) => act(async () => field().props.onChangeText(text));
const search = async (text: string) => {
  await type(text);
  await wait(290);
};
/** Location was allowed before. */
const allowed = (point: [number, number] | null = HERE) => {
  mockPermission = GRANTED;
  mockPosition.mockResolvedValue(point);
};
const comeBack = async (listen: jest.SpyInstance) => {
  await act(async () => listen.mock.calls.filter(([name]) => name === 'change').forEach(([, run]) => run('active')));
  await wait(20);
};
/** Held time, for waits too long to sit through. */
const withClock = async (run: (pass: (ms: number) => Promise<void>) => Promise<void>) => {
  jest.useFakeTimers();
  try {
    await run(async (ms) => {
      for (const step of [ms, 5, 5]) await act(async () => void (await jest.advanceTimersByTimeAsync(step)));
    });
  } finally {
    jest.useRealTimers();
  }
};
const lastRun = () => mockRun.mock.calls.at(-1)!;

beforeEach(() => {
  jest.clearAllMocks();
  queryClient.clear();
  mockPosition.mockReset().mockResolvedValue(null);
  mockPermission = NOT_ASKED;
  mockAnswer = DENIED;
  mockEnsure.mockReset().mockImplementation(async (id: string) => ({ id }));
  mockRun.mockReset().mockResolvedValue(EMPTY);
  mockNear.mockReset().mockResolvedValue([]);
  useRecentSearches.setState({ items: [] });
  useTrailCache.setState({ logs: [] });
});
afterEach(() => {
  act(() => tree.unmount());
  queryClient.clear();
  // An offline search starts a connection check; stop it.
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
});

describe('nothing typed', () => {
  it('without location: Near me, the filters and the 23 trails, and nothing asks for location', async () => {
    await open();
    expect(button('Near me')).toBeDefined();
    for (const label of ['Closest', 'Summits', 'Waterfalls', 'Lakes', 'Easier']) expect(selected(label)).toBe(false);
    expect(CATALOG_TRAILS).toHaveLength(23);
    expect(all()).toContain('23 popular trails');
    expect(button(`${CATALOG_TRAILS[0].name}, ${CATALOG_TRAILS[0].region}, moderately strenuous`)).toBeDefined();
    expect(mockRequest).not.toHaveBeenCalled();
    expect(all()).toContain('Trail data © OpenStreetMap contributors');
  });

  it('Near me asks, then shows trails near the hiker', async () => {
    await open();
    mockAnswer = GRANTED;
    mockPosition.mockResolvedValue(HERE);
    mockNear.mockResolvedValue([hit('k1', { wellKnown: true })]);
    await press('Near me');
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(headers()).toContain('Worth the drive');
    // Now it searches, so the filters keep their place.
    await press('Near me');
    expect(lastRun()[0]).toBe('Near me');
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('a filter searches near the hiker, stays on while that loads, and can be changed', async () => {
    allowed();
    const answers: ((found: SearchResult) => void)[] = [];
    mockRun.mockImplementation(() => new Promise((done) => answers.push(done)));
    await open();
    await press('Waterfalls');
    expect(lastRun()[0]).toBe('Near me');
    expect(lastRun()[1]).toMatchObject({ near: HERE, filters: { feature: 'waterfall' } });
    expect(selected('Waterfalls')).toBe(true);
    await press('Lakes');
    expect(lastRun()[1]).toMatchObject({ filters: { feature: 'lake' } });
    expect(mockRequest).not.toHaveBeenCalled();
    await act(async () => answers.forEach((done) => done(EMPTY)));
    await wait(10);
  });

  it('the map opens on the hiker before the trails arrive, then a place isn’t shown as the hiker', async () => {
    allowed();
    let arrive = (_: TrailHit[]) => {};
    mockNear.mockReturnValue(new Promise((done) => (arrive = done)));
    mockRun.mockResolvedValue({ ...denver, known: [hit('k1', { point: [-105.2, 39.6] })] });
    await open();
    expect(useSearchMap.getState()).toMatchObject({ trails: [], center: { point: HERE, you: true } });
    await act(async () => arrive([hit('d1', { point: [-105.3, 39.7] })]));
    await wait(20);
    expect(useSearchMap.getState().trails.map((t) => t.id)).toEqual(['d1']);
    await search('Denver');
    expect(useSearchMap.getState().center).toEqual({ point: DENVER.point, you: false });
  });

  it('says so when the hiker can’t be found', async () => {
    await open();
    mockAnswer = GRANTED;
    await press('Near me');
    expect(all()).toContain('Couldn’t find your location. Try again.');
    expect(button('Near me')).toBeDefined();
  });

  it('a first "Don’t Allow" stays here; the next tap opens Settings', async () => {
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await open();
    await press('Near me');
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(settings).not.toHaveBeenCalled();
    await press('Near me');
    expect(settings).toHaveBeenCalledTimes(1);
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('notices location allowed in Settings when the app comes back', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    mockPermission = DENIED;
    await open();
    allowed();
    mockNear.mockResolvedValue([hit('k1')]);
    await comeBack(listen);
    expect(headers()).toContain('Worth the drive');
    // A check that finds nothing keeps the last position; turning location off doesn't.
    mockPosition.mockResolvedValue(null);
    await comeBack(listen);
    expect(headers()).toContain('Worth the drive');
    mockPermission = DENIED;
    await comeBack(listen);
    expect(all()).toContain('23 popular trails');
  });

  it('a position that comes late doesn’t swap the list on screen', async () => {
    let arrive = (_: [number, number]) => {};
    mockPermission = GRANTED;
    mockPosition.mockImplementation(() => new Promise((done) => (arrive = done)));
    mockNear.mockResolvedValue([hit('k1')]);
    await open();
    await wait(1550);
    expect(all()).toContain('23 popular trails');
    await act(async () => arrive(HERE));
    await wait(20);
    expect(all()).toContain('23 popular trails');
    mockPosition.mockResolvedValue(HERE);
    await press('Near me');
    expect(headers()).toContain('Worth the drive');
  });

  it('Near me shows a late position that was held back, even if a new one doesn’t come', async () => {
    let arrive = (_: [number, number]) => {};
    mockPermission = GRANTED;
    mockPosition.mockImplementation(() => new Promise((done) => (arrive = done)));
    mockNear.mockResolvedValue([hit('k1')]);
    await open();
    await wait(1550);
    await act(async () => arrive(HERE));
    await wait(20);
    expect(all()).toContain('23 popular trails');
    await press('Near me');
    expect(headers()).toContain('Worth the drive');
  });

  it('Near me still shows trails when the position takes over 10 seconds', async () => {
    await open();
    let arrive = (_: [number, number]) => {};
    mockAnswer = GRANTED;
    mockPosition.mockImplementation(() => new Promise((done) => (arrive = done)));
    mockNear.mockResolvedValue([hit('k1')]);
    await withClock(async (pass) => {
      await act(async () => void button('Near me').props.onPress({}));
      await pass(10_100);
      expect(all()).toContain('Couldn’t find your location. Try again.');
      await act(async () => arrive(HERE));
      await pass(20);
      expect(headers()).toContain('Worth the drive');
    });
  });

  it('a slow lookup near the hiker gives way to the 23 trails', async () => {
    allowed();
    let finish = (_: TrailHit[]) => {};
    mockNear.mockImplementation(() => new Promise((done) => (finish = done)));
    await open();
    expect(all()).not.toContain('23 popular trails');
    await wait(4100);
    expect(all()).toContain('23 popular trails');
    await act(async () => finish([hit('k1')]));
    await wait(20);
    expect(all()).toContain('23 popular trails');
  });

  it('with location: the close trails, then the ones worth the drive', async () => {
    allowed();
    mockNear.mockResolvedValue({ close: [hit('c1', { name: 'Creek Loop', awayM: 3219 })], drive: [hit('k1', { name: 'Bear Peak', tag: 'summit' })] });
    await open();
    expect(headers()).toEqual(expect.arrayContaining(['Close by', 'Worth the drive']));
    const order = ['Close by', 'Creek Loop', 'Worth the drive', 'Bear Peak'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(mockNear).toHaveBeenCalledWith(HERE);
    expect(all()).toContain('Morrison, CO · 14 mi away · Summit');
    expect(all()).not.toContain('popular');
  });

  it('with location and nothing within reach: the 23', async () => {
    allowed();
    await open();
    expect(all()).toContain('23 popular trails');
  });
});

describe('name matches beside a place', () => {
  it('say how far only when that is known from the hiker, on screen and aloud', async () => {
    mockRun.mockResolvedValue(result({
      ...denver,
      best: hit('b', { name: 'Denver Trail', region: 'Moab, UT', awayM: null }),
      named: [hit('n1', { name: 'Denver Fork', awayM: null }), hit('n2', { name: 'Denver Loop', awayM: 1609 * 300 })],
    }));
    await open();
    await search('Denver');
    for (const label of ['Denver Trail, Moab, UT', 'Denver Fork, Morrison, CO', 'Denver Loop, Morrison, CO, 300 mi away', 'Trail m1, Morrison, CO, 14 mi away']) {
      expect([label, Boolean(button(label))]).toEqual([label, true]);
    }
  });

  it('Colorado Trail: the trails of that name come before the state’s', async () => {
    const colorado = place('Colorado', 'CO', { kind: 'state', label: 'Colorado', point: null });
    const named = [hit('r', { name: 'Colorado River Trail' }), hit('s1', { name: 'Colorado Trail (Segment 1)' })];
    mockRun.mockResolvedValue(result({ ...denver, place: colorado, also: [], named }));
    await open();
    await search('Colorado Trail');
    const order = ['Trails named “Colorado Trail”', 'Colorado Trail (Segment 1)', 'Colorado', 'Well known', 'Trails named “Colorado”', 'Colorado River Trail'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order).not.toContain(-1);
    await search('Colorado trails');
    expect(headers()).not.toContain('Trails named “Colorado Trail”');
    expect(at('Colorado Trail (Segment 1)')).toBeGreaterThan(at('Well known'));
  });
});

describe('recent searches', () => {
  beforeEach(() => useRecentSearches.setState({ items: ['Boulder, CO', 'Denver'] }));

  it('runs one at once, removes one, and clears them all', async () => {
    await open();
    await press('Remove Boulder, CO');
    expect(useRecentSearches.getState().items).toEqual(['Denver']);
    await press('Denver');
    expect(lastRun()[0]).toBe('Denver');
    expect(field().props.value).toBe('Denver');
    await press('Clear search');
    await press('Clear recent searches');
    expect(useRecentSearches.getState().items).toEqual([]);
    expect(all()).not.toContain('Recent');
  });

  it('saves a search when it is submitted or a trail is opened, not on each letter', async () => {
    useRecentSearches.setState({ items: [] });
    mockRun.mockResolvedValue(denver);
    await open();
    await search('Denver');
    expect(useRecentSearches.getState().items).toEqual([]);
    await act(async () => field().props.onSubmitEditing());
    expect(useRecentSearches.getState().items).toEqual(['Denver']);
    await search('Denver CO');
    await press('Mount Morrison Trail, Morrison, CO, 14 mi away, Summit');
    expect(useRecentSearches.getState().items).toEqual(['Denver CO', 'Denver']);
    expect(mockEnsure).toHaveBeenCalledWith('k1');
    expect(mockPush).toHaveBeenCalledWith('/trail/k1');
  });
});

describe('a place', () => {
  it('Denver: heading, other places, sections in order, four chips', async () => {
    mockRun.mockResolvedValue(denver);
    await open();
    await search('Denver');
    expect(headers()).toEqual(['Trails', 'Denver, CO', 'Well known nearby', 'More trails nearby', 'Trails named “Denver”']);
    expect(all()).toContain('Also');
    expect(button('Denver, NC')).toBeDefined();
    expect(button('Denver, PA')).toBeDefined();
    const order = ['Denver, CO', 'Denver, NC', 'Summits', 'Waterfalls', 'Easier', 'In town', 'Well known nearby', 'Mount Morrison Trail', 'More trails nearby', 'Trail m1', 'Trails named “Denver”', 'Denver Fork'].map(at);
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(all()).toContain('Trail data © OpenStreetMap contributors');
  });

  it('a tapped place is used as it is, with its name in the field', async () => {
    mockRun.mockResolvedValue(denver);
    await open();
    await search('Denver');
    expect(mockRun).toHaveBeenCalledTimes(1);
    await press('Denver, NC');
    // Some keyboards send the new text back.
    await type('Denver, NC');
    await wait(290);
    expect(field().props.value).toBe('Denver, NC');
    expect(mockRun).toHaveBeenCalledTimes(2);
    expect(lastRun()[0]).toBe('Denver, NC');
    expect(lastRun()[1].picked?.id).toBe('Denver-NC');
    expect(useRecentSearches.getState().items).toEqual(['Denver, NC']);
    await search('Denver, N');
    expect(lastRun()[1].picked).toBeUndefined();
  });

  it('half a name: places to tap', async () => {
    mockRun.mockResolvedValue(result({ suggestions: [DENVER] }));
    await open();
    await search('Denv');
    expect(all()).not.toContain('No trails match');
    mockRun.mockResolvedValue(denver);
    await press('Denver, CO');
    expect(lastRun()[1].picked).toEqual(DENVER);
    expect(headers()).toContain('Denver, CO');
  });

  it('only other trails near Ames', async () => {
    mockRun.mockResolvedValue(result({ place: AMES, more: [hit('a')] }));
    await open();
    await search('Ames');
    expect(headers()).toEqual(['Trails', 'Trails near Ames, IA']);
    expect(all()).not.toContain('Well known');
  });

  it('a state: its name, no distance, no In town', async () => {
    const colorado = { ...place('Colorado', 'CO'), id: 'state:CO', label: 'Colorado', kind: 'state' as const, point: null };
    mockRun.mockResolvedValue(result({ place: colorado, known: [hit('k', { awayM: null })], more: [hit('m', { awayM: null })] }));
    await open();
    await search('Colorado');
    expect(headers()).toEqual(['Trails', 'Colorado', 'Well known', 'More trails']);
    expect(all()).not.toContain('away');
    expect(button('In town')).toBeUndefined();
    expect(button('Summits')).toBeDefined();
  });

  it('near me is headed Near you', async () => {
    allowed();
    mockRun.mockResolvedValue(result({ nearMe: true, known: [hit('k')], more: [hit('m')] }));
    await open();
    await press('Waterfalls');
    expect(lastRun()[1].near).toEqual(HERE);
    expect(headers().slice(0, 3)).toEqual(['Trails', 'Near you', 'Well known nearby']);
  });

  it('the best match and the hiker’s own trails come first', async () => {
    mockRun.mockResolvedValue({ ...denver, best: hit('b', { name: 'Denver Trail' }), yours: [userTrail('u', 'Denver loop')] });
    await open();
    await search('Denver');
    expect(headers().slice(1, 4)).toEqual(['Best match', 'Added by you', 'Denver, CO']);
  });

  it('a named trail shows above the empty note', async () => {
    mockRun.mockResolvedValue(result({
      place: place('Chicago', 'IL'), named: [hit('c', { name: 'Chicago Lakes' })], asked: { feature: 'lake' },
      notes: ['No lake trails within 60 miles.'],
    }));
    await open();
    await search('Chicago Lakes');
    expect(at('Chicago Lakes')).toBeGreaterThan(-1);
    expect(at('Chicago Lakes')).toBeLessThan(at('No lake trails within 60 miles.'));
  });
});

describe('rows', () => {
  it('show distance away, never a catalog length; a hiked trail shows the hiker’s own', async () => {
    useTrailCache.setState({ logs: [{ id: 'l', trail_id: 'm1', created_at: '2026-01-01', distance_km: 8.04672 } as never] });
    mockRun.mockResolvedValue({ ...denver, yours: [userTrail('u', 'Denver loop')] });
    await open();
    await search('Denver');
    expect(all()).toContain('Morrison, CO · 14 mi away · Summit');
    expect(all()).toMatch(/Morrison, CO · 5(\.0+)? mi(?! away)/);
    expect(all()).not.toContain('61.5');
    expect(all()).not.toMatch(/not hiked yet/i);
    expect(all()).not.toMatch(/popular|hikers|loved/i);
  });

  it('says when a trail doesn’t open', async () => {
    mockRun.mockResolvedValue(denver);
    mockEnsure.mockResolvedValue(null);
    await open();
    await search('Denver');
    await press('Trail m1, Morrison, CO, 14 mi away');
    expect(mockPush).not.toHaveBeenCalled();
    expect(all()).toContain('Couldn’t open this trail. Try again.');
    // And can be tried again.
    mockEnsure.mockResolvedValue({ id: 'm1' });
    await press('Trail m1, Morrison, CO, 14 mi away');
    expect(mockEnsure).toHaveBeenCalledTimes(2);
    expect(mockPush).toHaveBeenCalledWith('/trail/m1');
    expect(all()).not.toContain('Couldn’t open this trail.');
  });

  it('a trail that hangs is given up after 10 seconds', async () => {
    mockRun.mockResolvedValue(denver);
    mockEnsure.mockImplementation(() => new Promise(() => {}));
    await open();
    await search('Denver');
    await withClock(async (pass) => {
      await act(async () => void button('Trail m1, Morrison, CO, 14 mi away').props.onPress({}));
      await pass(9_000);
      expect(all()).not.toContain('Couldn’t open this trail.');
      await pass(1_100);
      expect(all()).toContain('Couldn’t open this trail. Try again.');
    });
  });
});

describe('opening a trail', () => {
  const twice = (label: string) => act(async () => {
    const { onPress } = button(label).props;
    onPress({});
    onPress({});
  });

  it('a double tap opens one page, and coming back allows the next', async () => {
    await open();
    const label = `${CATALOG_TRAILS[0].name}, ${CATALOG_TRAILS[0].region}, moderately strenuous`;
    await twice(label);
    expect(mockPush).toHaveBeenCalledTimes(1);
    await act(async () => mockFocus());
    await twice(label);
    expect(mockPush).toHaveBeenCalledTimes(2);
  });

  it('the same for a trail that is fetched first', async () => {
    mockRun.mockResolvedValue(denver);
    await open();
    await search('Denver');
    await twice('Trail m1, Morrison, CO, 14 mi away');
    await wait(10);
    expect(mockEnsure).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it('typing something else cancels one still being fetched', async () => {
    mockRun.mockResolvedValue(denver);
    let fetched = (_: unknown) => {};
    mockEnsure.mockImplementationOnce(() => new Promise((done) => (fetched = done)));
    await open();
    await search('Denver');
    await press('Trail m1, Morrison, CO, 14 mi away');
    await search('Boulder');
    await act(async () => fetched({ id: 'm1' }));
    await wait(10);
    expect(mockPush).not.toHaveBeenCalled();
    await press('Trail m1, Morrison, CO, 14 mi away');
    expect(mockPush).toHaveBeenCalledWith('/trail/m1');
  });
});

describe('chips', () => {
  it('Waterfalls in Ames: says there are none, and the other chips still work', async () => {
    mockRun.mockImplementation(async (_, { filters }) =>
      filters?.feature === 'waterfall'
        ? result({ place: AMES, notes: ['No waterfall trails within 60 miles.'] })
        : result({ place: AMES, more: [hit('a')] }));
    await open();
    await search('Ames');
    await press('Waterfalls');
    expect(all()).toContain('No waterfall trails within 60 miles.');
    expect(all()).not.toContain('No trails match');
    expect([selected('Waterfalls'), selected('Summits')]).toEqual([true, false]);
    await press('Summits');
    expect(lastRun()[1].filters).toEqual({ feature: 'summit' });
    expect(all()).toContain('Trail a');
    expect([selected('Waterfalls'), selected('Summits')]).toEqual([false, true]);
    await press('In town');
    expect(lastRun()[1].inTown).toBe(true);
    // One distance at a time, sent in metres.
    await press('25 mi');
    expect(lastRun()[1].inTown).toBe(false);
    expect(lastRun()[1].withinM).toBe(40234);
    expect([selected('In town'), selected('25 mi')]).toEqual([false, true]);
  });

  it('the new filter chips send their filters', async () => {
    mockRun.mockResolvedValue(result({ place: AMES, more: [hit('a')] }));
    await open();
    await search('Ames');
    await press('Lakes');
    expect(lastRun()[1].filters).toEqual({ feature: 'lake' });
    await press('Harder');
    expect(lastRun()[1].filters).toEqual({ feature: 'lake', effort: 'harder' });
    await press('Loop');
    expect(lastRun()[1].filters).toEqual({ feature: 'lake', effort: 'harder', shape: 'loop' });
  });

  it('Closest puts every trail in one list, nearest first', async () => {
    mockRun.mockResolvedValue(result({
      place: AMES,
      known: [hit('k', { name: 'Far Known', awayM: 30_000, wellKnown: true })],
      more: [hit('m', { name: 'Near Other', awayM: 2_000 })],
    }));
    await open();
    await search('Ames');
    await press('Closest');
    expect(all()).toContain('Closest to Ames, IA');
    expect(all()).not.toContain('Well known nearby');
    expect(at('Near Other')).toBeLessThan(at('Far Known'));
  });

  it('a half-typed place shows its top trails under its row', async () => {
    mockRun.mockResolvedValue(result({
      suggestions: [DENVER],
      preview: { place: DENVER, trails: [hit('mm', { name: 'Mount Morrison Trail', wellKnown: true })] },
    }));
    await open();
    await search('Denv');
    expect(at('Top trails near Denver, CO')).toBeGreaterThan(at('Denver, CO'));
    expect(at('Mount Morrison Trail')).toBeGreaterThan(at('Top trails near Denver, CO'));
    expect(all()).not.toContain('No trails match');
  });

  it('a chip’s empty note is right under the chips, above trails of that name', async () => {
    const named = [hit('n', { name: 'Ames Loop' })];
    mockRun.mockImplementation(async (_, { filters }) =>
      filters?.feature ? result({ place: AMES, named, notes: ['No waterfall trails within 60 miles.'] }) : result({ place: AMES, more: [hit('a')], named }));
    await open();
    await search('Ames');
    await press('Waterfalls');
    expect(at('No waterfall trails within 60 miles.')).toBe(at('25 mi') + 1);
    expect(at('Ames Loop')).toBeGreaterThan(at('25 mi') + 1);
  });

  it('cleared, the note goes back below a trail of that name', async () => {
    mockRun.mockResolvedValue(result({ place: AMES, named: [hit('n', { name: 'Ames Lakes' })], asked: { feature: 'waterfall' }, notes: ['No trails in Apex within 60 miles of Ames, IA yet.'] }));
    await open();
    await search('Ames Falls');
    await press('Waterfalls');
    expect(selected('Waterfalls')).toBe(false);
    expect(at('Ames Lakes')).toBeLessThan(at('No trails in Apex within 60 miles of Ames, IA yet.'));
  });

  it('a tap never changes what is above the chips', async () => {
    mockRun.mockImplementation(async (_, { filters }) => (filters?.feature ? { ...denver, known: [] } : denver));
    await open();
    await search('Denver');
    const above = () => words().slice(0, at('Summits'));
    const before = above();
    await press('Waterfalls');
    expect(all()).not.toContain('Well known nearby');
    expect(above()).toEqual(before);
  });

  it('one set by the text is on, can be cleared, and resets with new text', async () => {
    mockRun.mockResolvedValue({ ...denver, asked: { feature: 'waterfall' } });
    await open();
    await search('waterfalls near Denver');
    expect(selected('Waterfalls')).toBe(true);
    await press('Waterfalls');
    expect(selected('Waterfalls')).toBe(false);
    // A second search, not the first one's saved answer.
    expect(mockRun).toHaveBeenCalledTimes(2);
    expect('feature' in (lastRun()[1].filters ?? {})).toBe(true);
    expect(lastRun()[1].filters?.feature).toBeUndefined();
    await search('waterfalls near Denver CO');
    expect('feature' in (lastRun()[1].filters ?? {})).toBe(false);
    expect(selected('Waterfalls')).toBe(true);
  });

  it('typing after a chip never runs the old text without it', async () => {
    mockRun.mockResolvedValue(denver);
    await open();
    await search('Denver');
    await press('Summits');
    expect(mockRun).toHaveBeenCalledTimes(2);
    await search('Boulder');
    expect(mockRun.mock.calls.map(([text]) => text)).toEqual(['Denver', 'Denver', 'Boulder']);
  });
});

describe('typing', () => {
  it('waits for a pause', async () => {
    await open();
    await type('De');
    await type('Denv');
    await wait(100);
    expect(mockRun).not.toHaveBeenCalled();
    await wait(200);
    expect(mockRun.mock.calls.map(([text]) => text)).toEqual(['Denv']);
  });

  it('an old answer never replaces a newer one, and is stopped', async () => {
    const answers: Record<string, (r: SearchResult) => void> = {};
    mockRun.mockImplementation((text) => new Promise((done) => (answers[text] = done)));
    await open();
    await search('Denver');
    await search('Ames');
    expect(mockRun.mock.calls[0][1].signal?.aborted).toBe(true);
    await act(async () => answers.Ames(result({ place: AMES, more: [hit('a')] })));
    await wait(10);
    await act(async () => answers.Denver(denver));
    await wait(10);
    expect(all()).toContain('Trails near Ames, IA');
    expect(all()).not.toContain('Denver, CO');
  });

  it('keeps the last results while the next load, but not after clearing the field', async () => {
    const waiting: (() => void)[] = [];
    mockRun.mockResolvedValueOnce(denver).mockImplementation(() => new Promise((done) => waiting.push(() => done(EMPTY))));
    await open();
    await search('Denver');
    await search('Boulder');
    expect(headers()).toContain('Denver, CO');
    await press('Clear search');
    await search('Ames');
    expect(headers()).toEqual(['Trails']);
    await act(async () => waiting.forEach((finish) => finish()));
  });

  it('never asks for location, and doesn’t wait long for it', async () => {
    mockPermission = GRANTED;
    mockPosition.mockImplementation(() => new Promise(() => {}));
    await open();
    await search('Denver');
    expect(mockRun).not.toHaveBeenCalled();
    await wait(1500);
    expect(lastRun()[1].near).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe('when something goes wrong', () => {
  it('failed: says so and tries again', async () => {
    mockRun.mockResolvedValueOnce(result({ status: 'failed' })).mockResolvedValue(denver);
    await open();
    await search('Denver');
    expect(all()).toContain('Couldn’t search.');
    expect(all()).not.toContain('No trails match');
    await press('Try again');
    expect(headers()).toContain('Denver, CO');
    expect(all()).not.toContain('Couldn’t search.');
  });

  it('a place whose trails didn’t load says so, above trails of that name, and tries again', async () => {
    mockRun.mockResolvedValueOnce({ ...denver, known: [], more: [], areaDown: true }).mockResolvedValue(denver);
    await open();
    await search('Denver');
    const failure = at('Couldn’t load trails near Denver, CO.');
    expect(failure).toBeGreaterThan(at('Denver, CO'));
    expect(failure).toBeLessThan(at('Denver Fork'));
    // Not kept: the same search asks again.
    await search('Denve');
    await search('Denver');
    expect(mockRun.mock.calls.map(([text]) => text)).toEqual(['Denver', 'Denve', 'Denver']);
    expect(all()).not.toContain('Couldn’t load');
  });

  it('near me that didn’t load', async () => {
    allowed();
    mockRun.mockResolvedValueOnce(result({ status: 'failed', nearMe: true, areaDown: true })).mockResolvedValue(result({ nearMe: true, more: [hit('m')] }));
    await open();
    await press('Waterfalls');
    expect(all()).toContain('Couldn’t load trails near you.');
    expect(all()).not.toContain('Couldn’t search.');
    await press('Try again');
    expect(all()).toContain('Trail m');
  });

  it('offline with a chip on: the chip can be cleared', async () => {
    mockRun.mockImplementation(async (_, { filters }) => (filters?.feature ? result({ status: 'offline' }) : denver));
    await open();
    await search('Denver');
    await press('Waterfalls');
    expect(all()).toContain('You’re offline. No saved trails match.');
    expect(selected('Waterfalls')).toBe(true);
    await press('Waterfalls');
    expect(headers()).toContain('Denver, CO');
  });

  it('a search that throws is a failure too', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockRun.mockRejectedValue(new Error('boom'));
    await open();
    await search('Denver');
    expect(all()).toContain('Couldn’t search.');
  });

  it('offline: saved trails', async () => {
    mockRun.mockResolvedValue(result({ status: 'offline', named: [hit('s', { awayM: null })] }));
    await open();
    await search('Denver');
    expect(all()).toContain('You’re offline. Showing saved trails.');
    expect(all()).toContain('Trail s');
    expect(all()).not.toContain('No trails match');
    expect(button('Summits')).toBeUndefined();
  });

  it('nothing found', async () => {
    await open();
    await search('zzzzzz');
    expect(all()).toContain('No trails match. Try a nearby town, or Near me. You can still name it when you log the hike.');
  });

  it('needs location: the button, with trails of that name', async () => {
    mockRun.mockImplementation(async (_, { near }) =>
      near ? result({ nearMe: true, more: [hit('lake')] }) : result({ status: 'needs-location', nearMe: true, best: hit('b', { name: 'Lake Trail' }), named: [hit('n')] }));
    await open();
    await search('Lake Trail');
    expect(headers()).toContain('Best match');
    expect(all()).toContain('Allow location to see trails near you.');
    expect(all()).toContain('Trail n');
    expect(mockRequest).not.toHaveBeenCalled();
    mockAnswer = GRANTED;
    mockPosition.mockResolvedValue(HERE);
    await press('Near me');
    expect(headers()).toContain('Near you');
    expect(lastRun()[1].near).toEqual(HERE);
  });

  it('location allowed, no position yet: says it is looking', async () => {
    mockPermission = GRANTED;
    let arrive = (_: null) => {};
    mockPosition.mockImplementation(() => new Promise((done) => (arrive = done)));
    mockRun.mockResolvedValue(result({ status: 'needs-location', nearMe: true }));
    await open();
    await press('Waterfalls');
    await wait(1550);
    expect(all()).toContain('Finding your location');
    expect(all()).not.toContain('Allow location');
    await act(async () => arrive(null));
    await wait(10);
    expect(all()).toContain('Couldn’t find your location. Try again.');
  });

  it('a request Apex can’t answer', async () => {
    const dogs = 'Apex doesn’t know which trails allow dogs yet.';
    mockRun.mockResolvedValue({ ...denver, notes: [dogs] });
    await open();
    await search('dog friendly hikes Denver');
    expect(at(dogs)).toBeGreaterThan(-1);
    expect(at(dogs)).toBeLessThan(at('Denver, CO'));
  });
});

describe('links', () => {
  it('?q= runs at once, from an array, at most 60 characters', async () => {
    await open({ q: ['x'.repeat(80), 'other'] });
    expect(mockRun).toHaveBeenCalledTimes(1);
    expect(lastRun()[0]).toBe('x'.repeat(60));
    expect(field().props.maxLength).toBe(60);
  });

  it('?focus=1 focuses the field once the screen has arrived', async () => {
    const focus = jest.spyOn(TextInput.prototype as unknown as { focus: () => void }, 'focus').mockImplementation(() => {});
    mockParams = { focus: ['1'] };
    // Held, so a busy computer can't reach the fallback first.
    jest.useFakeTimers();
    try {
      await act(async () => void (tree = create(<TrailsScreen />)));
      expect(focus).not.toHaveBeenCalled();
      act(() => mockListeners.transitionEnd({ data: { closing: false } }));
      expect(focus).toHaveBeenCalledTimes(1);
      await act(async () => void jest.advanceTimersByTime(700));
      expect(focus).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

it('tells a screen reader what arrived, once', async () => {
  const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
  mockRun.mockResolvedValue(denver);
  await open();
  await search('Denver');
  expect(say.mock.calls.map(([words]) => words)).toEqual(['Denver, CO. 3 trails.']);
});

it('tells a screen reader how looking for the hiker ended', async () => {
  const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
  mockPermission = GRANTED;
  let arrive = (_: null) => {};
  mockPosition.mockImplementation(() => new Promise((done) => (arrive = done)));
  mockRun.mockResolvedValue(result({ status: 'needs-location', nearMe: true }));
  await open();
  await press('Waterfalls');
  await wait(1550);
  await act(async () => arrive(null));
  await wait(10);
  expect(say.mock.calls.map(([words]) => words)).toEqual(['Finding your location', 'Couldn’t find your location. Try again.']);
});

it('tells a screen reader that Near me couldn’t find the hiker', async () => {
  const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
  await open();
  mockAnswer = GRANTED;
  await press('Near me');
  expect(say.mock.calls.map(([words]) => words)).toEqual(['Couldn’t find your location. Try again.']);
});

it('asks again for nearby trails when they failed', async () => {
  allowed();
  mockNear.mockRejectedValue(new Error('down'));
  await open();
  expect(all()).toContain('23 popular trails');
  act(() => tree.unmount());
  mockNear.mockResolvedValue([hit('k')]);
  await open();
  expect(headers()).toContain('Worth the drive');
});

it('keeps the search and the hiker’s position off the disk', async () => {
  allowed();
  mockNear.mockResolvedValue([hit('k')]);
  mockRun.mockResolvedValue(denver);
  await open();
  await search('Denver');
  const keep = persistOptions.dehydrateOptions!.shouldDehydrateQuery!;
  const queries = queryClient.getQueryCache().getAll();
  expect(queries.filter((q) => JSON.stringify(q.queryKey).includes('-104.98765')).length).toBeGreaterThan(1);
  expect(queries.filter((q) => keep(q)).filter((q) => JSON.stringify([q.queryKey, q.state.data]).includes('-104.98765'))).toEqual([]);
  expect(queries.every((q) => q.queryKey[0] !== 'trailSearch' || !keep(q))).toBe(true);
});

it('every button is at least 44 points tall', async () => {
  useRecentSearches.setState({ items: ['Denver'] });
  mockRun.mockResolvedValue(denver);
  await open();
  for (const label of ['Near me', 'Waterfalls', 'Denver', 'Remove Denver', 'Clear recent searches']) expect(tall(label)).toBe(true);
  await search('Denver');
  for (const label of ['Summits', 'Denver, NC', 'Trail m1, Morrison, CO, 14 mi away', 'Clear search']) expect(tall(label)).toBe(true);
  // One list scrolls up and down; the chip row only scrolls sideways.
  expect(tree.root.findAllByType(ScrollView).filter((view) => !view.props.horizontal)).toHaveLength(1);
});
/** The touch area is the button's own view, so its own height counts, not that of something inside. */
function tall(label: string): boolean {
  const [area] = tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === label);
  const { minHeight, height } = StyleSheet.flatten(area.props.style) ?? {};
  return Number(height ?? minHeight ?? 0) >= 44;
}
