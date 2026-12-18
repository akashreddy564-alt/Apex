import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AccessibilityInfo, AppState, Dimensions, Linking, StyleSheet, Text } from 'react-native';

import type { TrailHit } from '@/lib/trailSearchRules';
import type { Trail } from '@/types/trail';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));

const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockFocus = new Set<() => void | (() => void)>();
/** What each focus effect runs when Home goes out of view. */
const mockLeave = new Map<() => void, (() => void) | undefined>();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockNavigate }),
  useScrollToTop: () => {},
  useFocusEffect: (run: () => void | (() => void)) => {
    jest.requireActual<typeof import('react')>('react').useEffect(() => {
      mockFocus.add(run);
      mockLeave.set(run, run() ?? undefined);
      return () => {
        mockFocus.delete(run);
        mockLeave.get(run)?.();
      };
    }, [run]);
  },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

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

const mockProfile = {
  configured: true,
  session: null as null | object,
  profile: null as null | object,
  loading: false,
  error: null as null | string,
  refetch: jest.fn(),
};
jest.mock('@/hooks/useProfile', () => ({ useMyProfile: () => mockProfile }));

const mockKnownPosition = jest.fn();
const mockPopularNear = jest.fn();
const mockFetchCatalogTrails = jest.fn();
const mockEnsure = jest.fn();
jest.mock('@/lib/catalogRemote', () => ({
  knownPosition: () => mockKnownPosition(),
  popularNear: (...args: unknown[]) => mockPopularNear(...args),
  fetchCatalogTrails: (...args: unknown[]) => mockFetchCatalogTrails(...args),
  ensureTrail: (id: string) => mockEnsure(id),
}));
const mockNear = jest.fn<Promise<TrailHit[]>, [[number, number], { known?: boolean; limit?: number }]>();
jest.mock('@/lib/trailSearch', () => ({
  // A rejected mock is a call that failed.
  trailsNear: (point: [number, number], options: { known?: boolean }) =>
    mockNear(point, options).then((hits) => ({ hits, state: 'ok' }), () => ({ hits: [], state: 'failed' })),
}));

// The rest of Home, which isn't tested here.
jest.mock('@/components/motion/TopoHeader', () => ({ TopoHeader: () => null }));
jest.mock('@/components/social/TrailWordsCard', () => ({ TrailWordsCard: () => null }));
jest.mock('@/components/habit/NotificationAsk', () => ({ NotificationAsk: () => null }));
jest.mock('@/components/home/TastePicks', () => ({ TastePicks: () => null }));
jest.mock('@/components/safety/useSafetyMenu', () => ({ useSafetyMenu: () => () => {} }));
jest.mock('@/hooks/useNotifications', () => ({ useUnreadCount: () => 0 }));
jest.mock('@/hooks/useFollows', () => ({ useMyFollowing: () => ({ people: [], loading: false }) }));
jest.mock('@/hooks/useMyRankedTrails', () => ({ useMyRankedTrails: () => new Map() }));
jest.mock('@/hooks/useFeed', () => ({
  useFeed: () => ({ posts: [], loading: false, refreshing: false, error: null, refetch: () => {}, loadMore: () => {}, loadingMore: false, hasMore: false }),
  useLike: () => () => {},
}));
jest.mock('@/hooks/useGamePosts', () => ({ useGamePosts: () => ({ posts: [], refetch: () => {} }), useGameLike: () => () => {} }));

jest.mock('@/hooks/useWeekendPick', () => ({ useWeekendPick: () => ({ pick: null, weather: null, skip: () => {} }) }));

/* eslint-disable import/first */
import { QueryClientProvider } from '@tanstack/react-query';
import HomeScreen from '@/app/(tabs)/index';
import { NearbyTrails } from '@/components/home/NearbyTrails';
import { SignInStrip, StartHikeCard } from '@/components/home/StartHikeCard';
import { TopTrails } from '@/components/home/TopTrails';
import { WeekHero } from '@/components/home/WeekHero';
import { CATALOG_TRAILS } from '@/lib/catalog';
import { persistOptions, queryClient } from '@/lib/queryClient';
import { useOnboarding } from '@/stores/onboardingStore';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';
/* eslint-enable import/first */

let tree: ReactTestRenderer;
function draw(element: React.ReactElement): ReactTestRenderer {
  act(() => {
    tree = create(element);
  });
  return tree;
}

const flat = (node: unknown): string =>
  [node].flat(Infinity).map((n) => (n && typeof n === 'object' ? flat((n as { props?: { children?: unknown } }).props?.children) : typeof n === 'boolean' ? '' : String(n ?? ''))).join('');
const text = (tree: ReactTestRenderer) =>
  tree.root
    .findAllByType(Text)
    .map((node) => flat(node.props.children))
    .join(' | ')
    // A card's town and distance are two texts on one line.
    .replaceAll(' | \u00a0· ', ' · ');

const pressable = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!;

const ranking = (trail_id: string, score: number, position: string) => ({
  id: `r-${trail_id}`,
  user_id: 'me',
  trail_id,
  hike_type: 'hike',
  bucket: 'loved' as const,
  position,
  comparison_count: 2,
  score,
  updated_at: new Date().toISOString(),
});

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockProfile, { configured: true, session: null, profile: null, loading: false, error: null });
  mockProfile.refetch.mockReset();
  mockPush.mockReset();
  mockNavigate.mockReset();
  mockPermission = NOT_ASKED;
  mockAnswer = DENIED;
  mockRequest.mockClear();
  mockKnownPosition.mockReset().mockResolvedValue(null);
  mockPopularNear.mockReset().mockResolvedValue([]);
  mockNear.mockReset().mockResolvedValue([]);
  mockEnsure.mockReset().mockImplementation(async (id: string) => ({ id }));
  mockFetchCatalogTrails.mockReset().mockResolvedValue([]);
  queryClient.clear();
  useRankingStore.setState({ rankings: [], comparisons: [] });
  useTrailCache.setState({ logs: [], trails: CATALOG_TRAILS });
  useOnboarding.setState({ seen: true });
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
  jest.restoreAllMocks();
  queryClient.clear();
});

describe('a new user', () => {
  it('sees the week card at zero against the goal, and it opens the goal', () => {
    const tree = draw(<WeekHero />);
    expect(text(tree)).toContain('THIS WEEK');
    expect(text(tree)).toContain('Goal 3,000 ft');
    act(() => pressable(tree, 'This week').props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/goal');
  });

  it('can start a hike from Home, which opens Log', () => {
    const tree = draw(<StartHikeCard />);
    expect(text(tree)).toContain('Start a hike');
    expect(text(tree)).toContain('Records your route, even locked');
    act(() => pressable(tree, 'Start a hike').props.onPress());
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/log');
  });

  it('sees three empty top-trail slots and an invitation to rank', () => {
    const tree = draw(<TopTrails />);
    const shown = text(tree);
    expect(shown).toContain('Your top trails');
    expect(shown).toContain('Rank your first hike and it lands here');
    for (const slot of ['#1', '#2', '#3']) expect(shown).toContain(slot);
  });

  it('gets a sign-in strip that opens sign-in', () => {
    const tree = draw(<SignInStrip />);
    expect(text(tree)).toContain("Sign in to follow hikers");
    act(() => pressable(tree, "Sign in to follow hikers").props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/account');
  });
});

describe('Your top trails', () => {
  it('shows the rankings there are, then empty slots for the rest', () => {
    const [a, b] = CATALOG_TRAILS;
    useRankingStore.setState({ rankings: [ranking(a.id, 9.84, 'a0'), ranking(b.id, 9.12, 'a1')] });
    const tree = draw(<TopTrails />);
    const shown = text(tree);
    expect(shown).toContain(a.name);
    expect(shown).toContain(b.name);
    expect(shown).toContain('#3');
    expect(shown).not.toContain('#1');
    expect(shown).toContain('All 2');
    act(() => pressable(tree, 'All 2 ranked trails').props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/rankings');
  });

  it('fetches a ranked trail the phone has not seen yet', () => {
    const missing = '22222222-2222-4222-8222-222222222222';
    useRankingStore.setState({ rankings: [ranking(missing, 9.5, 'a0')] });
    const tree = draw(<TopTrails />);
    expect(text(tree)).toContain('Loading trail');
    expect(mockFetchCatalogTrails).toHaveBeenCalledWith([missing]);
  });
});

const HERE: [number, number] = [-104.98765, 39.71234];
/** About 1.7 km away. */
const ALONG: [number, number] = [-104.96765, 39.71234];
const TITLES = ['Well-known trails near you', 'Trails near you', 'Popular on Apex'];

const hit = (id: string, over: Partial<TrailHit> = {}): TrailHit => ({
  id, name: `Trail ${id}`, region: 'Morrison, CO', tag: null, wellKnown: false, point: null, awayM: 22_531, ...over,
});
const hits = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => hit(`${prefix}${i + 1}`));
const line = (id: string, over: Partial<Trail> = {}): Trail => ({
  id, name: `Trail ${id}`, region: 'Morrison, CO', distance_km: 99, elevation_gain_m: 1234, peak_elevation_m: null,
  path: { type: 'LineString', coordinates: [[-105.2, 39.66], [-105.21, 39.67]] }, elevation_profile: [],
  avg_moving_time_seconds: null, created_at: '', updated_at: '', source: 'catalog', trailhead: [-105.2, 39.66], ...over,
});

const settle = async (ms = 0) => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      if (jest.isMockFunction(setTimeout) || 'clock' in setTimeout) await jest.advanceTimersByTimeAsync(i === 0 ? ms : 5);
      else await new Promise((done) => setTimeout(done, i === 0 ? ms : 5));
    });
  }
};
const openRow = async () => {
  draw(<NearbyTrails />);
  await settle();
};
const leave = async () => {
  await act(async () => [...mockFocus].forEach((run) => mockLeave.get(run)?.()));
  await settle();
};
const comeBack = async () => {
  await act(async () => [...mockFocus].forEach((run) => mockLeave.set(run, run() ?? undefined)));
  await settle();
};
const holdClock = () => jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate'] });
/** The app returns from the background. */
const resume = async (listen: jest.SpyInstance) => {
  await act(async () => listen.mock.calls.filter(([name]) => name === 'change').forEach(([, run]) => run('active')));
  await settle();
};
const title = () =>
  tree.root.findAll((n) => n.type === Text && n.props.accessibilityRole === 'header').map((n) => flat(n.props.children)).find((t) => TITLES.includes(t));
/** The names on the cards, in order. */
const names = () => text(tree).split(' | ').filter((t) => /^Trail [a-z]+\d*$/.test(t));
const located = (point: [number, number] | null = HERE) => {
  mockPermission = GRANTED;
  mockKnownPosition.mockResolvedValue(point);
};
/** The server: well-known trails, then any. Lines load into the cache. */
const serve = (known: TrailHit[], any: TrailHit[]) =>
  mockNear.mockImplementation(async (_, options) => (options.known ? known : any));
const lines = (without: string[] = []) =>
  mockFetchCatalogTrails.mockImplementation(async (ids: string[]) => {
    const cache = useTrailCache.getState();
    const missing = ids.filter((id) => !cache.getTrail(id) && !without.includes(id)).map((id) => line(id));
    cache.rememberTrails(missing);
    return missing;
  });

describe('trails near you', () => {
  it('without location: bundled trails with their town, and nothing asks for location', async () => {
    await openRow();
    expect(title()).toBe('Popular on Apex');
    expect(pressable(tree, 'Near me')).toBeDefined();
    expect(text(tree)).toContain(CATALOG_TRAILS[0].name);
    expect(text(tree)).toContain(CATALOG_TRAILS[0].region);
    expect(text(tree)).not.toMatch(/\d (mi|ft)\b/);
    expect(mockNear).not.toHaveBeenCalled();
    expect(mockPopularNear).not.toHaveBeenCalled();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('eight well-known trails in the server’s order, with the distance away only', async () => {
    located();
    serve(hits('k', 10), []);
    // One is on the phone already, so the fetch doesn't return it.
    useTrailCache.getState().rememberTrails([line('k3')]);
    lines();
    await openRow();
    expect(title()).toBe('Well-known trails near you');
    expect(names()).toEqual(hits('k', 8).map((h) => h.name));
    expect(mockNear).toHaveBeenCalledWith(HERE, expect.objectContaining({ known: true }));
    expect(text(tree)).toContain('Morrison · 14 mi away');
    expect(text(tree)).not.toMatch(/61\.5|4,049|hiker|popular/i);
    expect(pressable(tree, 'Near me')).toBeUndefined();
  });

  it('fills up with other trails, without repeats, known ones first', async () => {
    located();
    serve(hits('k', 2), [hit('a1'), hit('k2'), ...hits('b', 12)]);
    lines();
    await openRow();
    expect(title()).toBe('Well-known trails near you');
    expect(names()).toEqual(['Trail k1', 'Trail k2', 'Trail a1', 'Trail b1', 'Trail b2', 'Trail b3', 'Trail b4', 'Trail b5']);
  });

  it('nothing well known: Trails near you', async () => {
    located();
    serve([], hits('a', 3));
    lines();
    await openRow();
    expect(title()).toBe('Trails near you');
    expect(names()).toEqual(['Trail a1', 'Trail a2', 'Trail a3']);
  });

  it('leaves out a trail whose line doesn’t load', async () => {
    located();
    serve([hit('k1')], hits('a', 3));
    lines(['k1', 'a2']);
    await openRow();
    expect(names()).toEqual(['Trail a1', 'Trail a3']);
    // The only well-known one isn't here.
    expect(title()).toBe('Trails near you');
  });

  it('without the new functions: popularNear, with no hiker counts', async () => {
    located();
    mockNear.mockRejectedValue(new Error('missing'));
    mockPopularNear.mockResolvedValue([{ trail: line('p1'), hikers: 12 }, { trail: line('p2'), hikers: 0 }]);
    await openRow();
    expect(mockPopularNear).toHaveBeenCalledWith(...HERE);
    expect(title()).toBe('Trails near you');
    expect(names()).toEqual(['Trail p1', 'Trail p2']);
    expect(text(tree)).toMatch(/Morrison · 1[12] mi away/);
    expect(text(tree)).not.toMatch(/12 hikers|hiker|popular/i);
  });

  it('nothing from the server, near Zion: the bundled trails within 60 miles', async () => {
    located([-113, 37.2]);
    mockNear.mockRejectedValue(new Error('down'));
    mockPopularNear.mockRejectedValue(new Error('down'));
    await openRow();
    expect(title()).toBe('Trails near you');
    expect(text(tree)).toMatch(/Angels Landing \| Zion · 4\.\d mi away/);
    expect(text(tree)).toMatch(/Bryce Canyon · 5\d mi away/);
    expect(text(tree)).not.toContain('Delicate Arch');
  });

  it('nothing from the server, in Texas: the hand-picked trails, not called nearby', async () => {
    located([-97.74, 30.27]);
    mockNear.mockRejectedValue(new Error('down'));
    await openRow();
    expect(title()).toBe('Popular on Apex');
    expect(text(tree)).toContain(`${CATALOG_TRAILS[0].name} | ${CATALOG_TRAILS[0].region}`);
    expect(text(tree)).not.toMatch(/\d mi\b/);
    // Location is on already.
    expect(pressable(tree, 'Near me')).toBeUndefined();
  });

  it('says aloud that a trail didn’t open', async () => {
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
    located();
    mockNear.mockRejectedValue(new Error('missing'));
    mockPopularNear.mockResolvedValue([{ trail: line('p1'), hikers: 0 }]);
    mockEnsure.mockResolvedValue(null);
    await openRow();
    const card = tree.root.findAll((n) => /^Trail p1/.test(n.props.accessibilityLabel ?? '') && typeof n.props.onPress === 'function')[0];
    await act(async () => card.props.onPress({}));
    await settle();
    expect(text(tree)).toContain('Couldn’t open this trail. Try again.');
    expect(say.mock.calls.map(([words]) => words)).toEqual(['Couldn’t open this trail. Try again.']);
  });

  it('a long name and town fit the room every card keeps, and the distance stays whole', async () => {
    located();
    serve(hits('k', 8), []);
    useTrailCache.getState().rememberTrails([line('k1', { region: 'White Mountains, NH' })]);
    lines();
    await openRow();
    const card = pressable(tree, 'Trail k1, White Mountains, NH, 14 mi away');
    const texts = card.findAllByType(Text).map((n) => ({ words: flat(n.props.children), lines: n.props.numberOfLines, style: StyleSheet.flatten(n.props.style) }));
    const name = texts.find(({ words }) => words === 'Trail k1')!;
    const place = texts.find(({ words }) => words.startsWith('White Mountains'))!;
    const room = card.findAll((n) => StyleSheet.flatten(n.props.style)?.minHeight > 0 && n.findAllByType(Text).length > 1).map((n) => StyleSheet.flatten(n.props.style)).at(-1)!;
    expect([name.lines, place.lines]).toEqual([2, 1]);
    const { fontScale } = Dimensions.get('window');
    const words = (name.lines * name.style.lineHeight + place.lines * place.style.lineHeight) * fontScale;
    expect(words + 1 + 2 * room.paddingVertical).toBe(room.minHeight);
    expect(place.style.flexShrink).toBe(1);
    const away = texts.find(({ words }) => words.endsWith('14 mi away'))!;
    expect([away.words, away.lines, away.style.flexShrink]).toEqual(['\u00a0· 14 mi away', 1, 0]);
  });

  it('a hiked trail shows the hiker’s own distance instead', async () => {
    useTrailCache.setState({ logs: [{ id: 'l', trail_id: 'k1', created_at: '2026-01-01', distance_km: 8.04672 } as never] });
    located();
    serve(hits('k', 8), []);
    lines();
    await openRow();
    expect(text(tree)).toContain('Morrison · 5.0 mi |');
    expect(pressable(tree, 'Trail k1, Morrison, CO, you hiked 5.0 mi')).toBeDefined();
    expect(pressable(tree, 'Trail k2, Morrison, CO, 14 mi away')).toBeDefined();
  });

  it('a card opens its trail once, however often it is tapped', async () => {
    located();
    serve(hits('k', 8), []);
    lines();
    await openRow();
    act(() => {
      const { onPress } = pressable(tree, 'Trail k1, Morrison, CO, 14 mi away').props;
      onPress({});
      onPress({});
    });
    expect(mockPush.mock.calls).toEqual([['/trail/k1']]);
  });
});

describe('Near me on Home', () => {
  it('asks, then shows trails near the hiker', async () => {
    await openRow();
    mockAnswer = GRANTED;
    mockKnownPosition.mockResolvedValue(HERE);
    serve(hits('k', 8), []);
    lines();
    await act(async () => pressable(tree, 'Near me').props.onPress({}));
    await settle();
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(title()).toBe('Well-known trails near you');
  });

  it('a first "Don’t Allow" doesn’t open Settings; the next tap does', async () => {
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await openRow();
    const tap = async () => {
      await act(async () => pressable(tree, 'Near me').props.onPress({}));
      await settle();
    };
    await tap();
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(settings).not.toHaveBeenCalled();
    expect(title()).toBe('Popular on Apex');
    await tap();
    expect(settings).toHaveBeenCalledTimes(1);
  });

  it('says so, aloud too, when the hiker can’t be found', async () => {
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
    await openRow();
    mockAnswer = GRANTED;
    await act(async () => pressable(tree, 'Near me').props.onPress({}));
    await settle();
    expect(text(tree)).toContain('Couldn’t find your location. Try again.');
    expect(say.mock.calls.map(([words]) => words)).toEqual(['Couldn’t find your location. Try again.']);
    expect(title()).toBe('Popular on Apex');

    // Not said again, or still there, after a visit to another tab.
    await leave();
    await comeBack();
    expect(text(tree)).not.toContain('Couldn’t find your location.');
    expect(say).toHaveBeenCalledTimes(1);
  });

  it('is at least 44 points tall', async () => {
    await openRow();
    const style = StyleSheet.flatten(pressable(tree, 'Near me').props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
  });
});

describe('the row stays calm', () => {
  it('never shows Popular on Apex while the first nearby trails load', async () => {
    located();
    const waiting: (() => void)[] = [];
    mockNear.mockImplementation(() => new Promise((done) => waiting.push(() => done(hits('k', 8)))));
    lines();
    await openRow();
    expect(text(tree)).not.toContain('Popular on Apex');
    expect(text(tree)).not.toContain(CATALOG_TRAILS[0].name);
    waiting.forEach((finish) => finish());
    await settle();
    expect(title()).toBe('Well-known trails near you');
  });

  it('coming back soon loads nothing', async () => {
    located();
    serve(hits('k', 8), []);
    lines();
    await openRow();
    await comeBack();
    // A few hundred metres is the same place.
    mockKnownPosition.mockResolvedValue([HERE[0] + 0.003, HERE[1]]);
    await comeBack();
    // The well-known ones and the others, once.
    expect(mockNear).toHaveBeenCalledTimes(2);
  });

  it('coming back where there are no trails at all loads nothing either', async () => {
    located();
    await openRow();
    expect(mockNear).toHaveBeenCalledTimes(2);
    await comeBack();
    expect(mockNear).toHaveBeenCalledTimes(2);
    expect(mockPopularNear).toHaveBeenCalledTimes(1);
  });

  it('looks again soon when only the well-known lookup failed', async () => {
    located();
    lines();
    mockNear.mockImplementation(async (_, { known }) => {
      if (known) throw new Error('down');
      return hits('a', 8);
    });
    await openRow();
    expect(title()).toBe('Trails near you');
    serve(hits('k', 8), []);
    await comeBack();
    expect(title()).toBe('Well-known trails near you');
  });

  it('keeps a well-known row when only that lookup fails later', async () => {
    located();
    serve(hits('k', 8), []);
    lines();
    await openRow();
    mockNear.mockImplementation(async (_, { known }) => {
      if (known) throw new Error('down');
      return hits('a', 8);
    });
    mockKnownPosition.mockResolvedValue(ALONG);
    await comeBack();
    expect(title()).toBe('Well-known trails near you');
    expect(names()).toEqual(hits('k', 8).map((h) => h.name));
  });

  it('keeps a part row with well-known trails too', async () => {
    located();
    lines();
    mockNear.mockImplementation(async (_, { known }) => {
      if (!known) throw new Error('down');
      return hits('k', 3);
    });
    await openRow();
    expect(names()).toEqual(['Trail k1', 'Trail k2', 'Trail k3']);
    mockNear.mockImplementation(async (_, { known }) => {
      if (known) throw new Error('down');
      return hits('a', 8);
    });
    // Twice: what was kept can be kept again.
    for (let i = 0; i < 2; i++) {
      await comeBack();
      expect(title()).toBe('Well-known trails near you');
      expect(names()).toEqual(['Trail k1', 'Trail k2', 'Trail k3']);
    }
  });

  it('looks for both lists at once', async () => {
    located();
    mockNear.mockImplementation(() => new Promise(() => {}));
    await openRow();
    expect(mockNear.mock.calls.map(([, options]) => options.known ?? false)).toEqual([true, false]);
  });

  it('the app coming back: one look for the hiker, and old trails load again', async () => {
    holdClock();
    const listen = jest.spyOn(AppState, 'addEventListener');
    located();
    serve(hits('k', 8), []);
    lines();
    await openRow();
    await settle(5 * 60_000 + 1000);
    mockNear.mockClear();
    mockKnownPosition.mockClear();
    await resume(listen);
    expect(mockKnownPosition).toHaveBeenCalledTimes(1);
    expect(mockNear).toHaveBeenCalledTimes(2);
  });

  it('nothing loads while Home isn’t in view', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    located();
    serve(hits('k', 8), []);
    lines();
    await openRow();
    await leave();
    mockNear.mockClear();
    mockKnownPosition.mockClear().mockResolvedValue(ALONG);
    await resume(listen);
    expect(mockKnownPosition).not.toHaveBeenCalled();
    expect(mockNear).not.toHaveBeenCalled();
    await comeBack();
    expect(mockNear).toHaveBeenLastCalledWith(ALONG, expect.anything());
  });

  it('a position that arrives after Home is left loads nothing until Home is back', async () => {
    located();
    let arrive = (_: [number, number]) => {};
    mockKnownPosition.mockImplementation(() => new Promise((done) => (arrive = done)));
    serve(hits('k', 8), []);
    lines();
    await openRow();
    await leave();
    await act(async () => arrive(HERE));
    await settle();
    expect(mockNear).not.toHaveBeenCalled();
    mockKnownPosition.mockResolvedValue(HERE);
    await comeBack();
    expect(title()).toBe('Well-known trails near you');
  });

  describe('a slow first position', () => {
    let arrive = (_: [number, number]) => {};
    beforeEach(async () => {
      holdClock();
      located();
      mockKnownPosition.mockImplementation(() => new Promise((done) => (arrive = done)));
      serve(hits('k', 8), []);
      lines();
      await openRow();
    });

    it('keeps the placeholders up to 4 seconds, then shows the trails at once', async () => {
      await settle(3_000);
      expect(text(tree)).not.toContain('Popular on Apex');
      await act(async () => arrive(HERE));
      await settle();
      expect(title()).toBe('Well-known trails near you');
    });

    it('then Popular on Apex, which a late position replaces only when the hiker comes back', async () => {
      await settle(4_100);
      expect(title()).toBe('Popular on Apex');
      await act(async () => arrive(HERE));
      await settle(2_000);
      expect(title()).toBe('Popular on Apex');
      expect(mockNear).not.toHaveBeenCalled();
      mockKnownPosition.mockResolvedValue(HERE);
      await leave();
      await comeBack();
      expect(title()).toBe('Well-known trails near you');
    });

    it('or when they tap Near me', async () => {
      await settle(4_100);
      await act(async () => arrive(HERE));
      await settle();
      await act(async () => pressable(tree, 'Near me').props.onPress({}));
      await settle();
      expect(title()).toBe('Well-known trails near you');
    });

    it('a tap while it is still looking shows the trails as soon as it arrives', async () => {
      await settle(4_100);
      expect(pressable(tree, 'Near me').props.disabled).toBeFalsy();
      await act(async () => pressable(tree, 'Near me').props.onPress({}));
      await settle(3_000);
      await act(async () => arrive(HERE));
      await settle();
      expect(title()).toBe('Well-known trails near you');
    });
  });

  it('loads again after 5 minutes, after a failure, and after a move, keeping the cards meanwhile', async () => {
    holdClock();
    located();
    lines();
    mockNear.mockRejectedValue(new Error('down'));
    await openRow();
    // Bundled ones, a little way off.
    expect(title()).toBe('Trails near you');
    serve(hits('k', 8), []);
    await comeBack();
    expect(title()).toBe('Well-known trails near you');

    mockNear.mockClear();
    await settle(4 * 60_000);
    await comeBack();
    expect(mockNear).not.toHaveBeenCalled();
    await settle(61_000);
    await comeBack();
    expect(mockNear).toHaveBeenCalledTimes(2);

    const waiting: (() => void)[] = [];
    mockNear.mockImplementation(() => new Promise((done) => waiting.push(() => done(hits('m', 8)))));
    mockKnownPosition.mockResolvedValue(ALONG);
    await comeBack();
    expect(mockNear).toHaveBeenLastCalledWith(ALONG, expect.anything());
    expect(names()).toEqual(hits('k', 8).map((h) => h.name));
    waiting.forEach((finish) => finish());
    await settle();
    expect(names()).toEqual(hits('m', 8).map((h) => h.name));
  });

  it('keeps the last good cards when a later look fails nearby', async () => {
    located();
    serve(hits('k', 8), []);
    lines();
    await openRow();
    mockNear.mockRejectedValue(new Error('down'));
    mockKnownPosition.mockResolvedValue(ALONG);
    await comeBack();
    expect(names()).toEqual(hits('k', 8).map((h) => h.name));
    expect(title()).toBe('Well-known trails near you');
    // Distances are from where the hiker is now.
    expect(text(tree)).toContain('Morrison · 13 mi away');
  });

  it('an old answer never replaces a newer one', async () => {
    located();
    const answers: ((found: TrailHit[]) => void)[] = [];
    mockNear.mockImplementation(() => new Promise((done) => answers.push(done)));
    lines();
    await openRow();
    mockKnownPosition.mockResolvedValue(ALONG);
    await comeBack();
    expect(answers).toHaveLength(4);
    answers.slice(2).forEach((answer) => answer(hits('m', 8)));
    await settle();
    answers.slice(0, 2).forEach((answer) => answer(hits('k', 8)));
    await settle();
    expect(names()).toEqual(hits('m', 8).map((h) => h.name));
  });

  it('a slow network ends in the bundled trails nearby, not an empty row', async () => {
    holdClock();
    located();
    const never = () => new Promise<never>(() => {});
    mockNear.mockImplementation(never);
    mockPopularNear.mockImplementation(never);
    await openRow();
    await settle(6_100);
    expect(title()).toBe('Trails near you');
    expect(text(tree)).toMatch(/Royal Arch \| Boulder · \d+ mi away/);
  });

  it('lines that hang: the cards already on the phone', async () => {
    holdClock();
    located();
    serve(hits('k', 8), []);
    useTrailCache.getState().rememberTrails([line('k2')]);
    mockFetchCatalogTrails.mockImplementation(() => new Promise(() => {}));
    await openRow();
    await settle(6_100);
    expect(names()).toEqual(['Trail k2']);
  });

  it('looks again when onboarding ends', async () => {
    useOnboarding.setState({ seen: false });
    await openRow();
    expect(title()).toBe('Popular on Apex');
    located();
    serve(hits('k', 8), []);
    lines();
    await act(async () => useOnboarding.setState({ seen: true }));
    await settle();
    expect(title()).toBe('Well-known trails near you');
  });

  it.each([['the app becomes active, then onboarding ends', true], ['onboarding ends, then the app becomes active', false]])(
    'location allowed in onboarding, with a slow position: %s',
    async (_, activeFirst) => {
      holdClock();
      const listen = jest.spyOn(AppState, 'addEventListener');
      useOnboarding.setState({ seen: false });
      serve(hits('k', 8), []);
      lines();
      await openRow();
      await settle(5_000);
      expect(title()).toBe('Popular on Apex');
      let arrive = (_point: [number, number]) => {};
      mockPermission = GRANTED;
      mockKnownPosition.mockImplementation(() => new Promise((done) => (arrive = done)));
      const finish = async () => {
        await act(async () => useOnboarding.setState({ seen: true }));
        await settle();
      };
      if (activeFirst) await resume(listen);
      await finish();
      if (!activeFirst) await resume(listen);
      await settle(3_000);
      await act(async () => arrive(HERE));
      await settle();
      expect(title()).toBe('Well-known trails near you');
    },
  );

  it('goes back to Popular on Apex when location is turned off', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    located();
    serve(hits('k', 8), []);
    lines();
    await openRow();
    mockPermission = DENIED;
    await act(async () => listen.mock.calls.filter(([name]) => name === 'change').forEach(([, run]) => run('active')));
    await settle();
    expect(title()).toBe('Popular on Apex');
  });

  it('keeps the hiker’s position off the disk', async () => {
    located();
    serve(hits('k', 8), []);
    lines();
    await openRow();
    const keep = persistOptions.dehydrateOptions!.shouldDehydrateQuery!;
    const placed = queryClient.getQueryCache().getAll().filter((q) => JSON.stringify([q.queryKey, q.state.data]).includes('-104.98765'));
    expect(placed.length).toBeGreaterThan(0);
    expect(placed.filter((q) => keep(q))).toEqual([]);
  });
});

describe('the search bar on Home', () => {
  const LABEL = 'Search a city, park or trail';
  const home = async () => {
    draw(<QueryClientProvider client={queryClient}><HomeScreen /></QueryClientProvider>);
    await settle();
  };
  const signIn = () =>
    Object.assign(mockProfile, { session: { user: { id: 'me' } }, profile: { id: 'me', display_name: 'Sam', avatar_path: null } });

  it('signed in: a magnifier in the header, before the bell, and no bar, so the feed sits higher', async () => {
    signIn();
    await home();
    const button = pressable(tree, LABEL);
    expect(button.props.accessibilityRole).toBe('button');
    expect(button.props.className).toContain('ml-auto');
    expect(pressable(tree, 'Notifications').props.className).not.toContain('ml-auto');
    const labels = tree.root.findAll((n) => typeof n.props.accessibilityLabel === 'string').map((n) => n.props.accessibilityLabel);
    expect(labels.indexOf(LABEL)).toBeLessThan(labels.indexOf('Notifications'));
    expect(text(tree).indexOf(LABEL)).toBe(-1);
  });

  it('signed out: one button under the header, and no magnifier', async () => {
    await home();
    expect(pressable(tree, LABEL).props.accessibilityRole).toBe('button');
    expect(pressable(tree, 'Search trails')).toBeUndefined();
    // The bell moves to the right edge in its place.
    expect(pressable(tree, 'Notifications').props.className).toContain('ml-auto');
    const labels = tree.root.findAll((n) => typeof n.props.accessibilityLabel === 'string').map((n) => n.props.accessibilityLabel);
    expect(labels.indexOf('Apex')).toBeGreaterThan(-1);
    expect(labels.indexOf(LABEL)).toBeGreaterThan(labels.indexOf('Notifications'));
    const shown = text(tree);
    expect(shown.indexOf(LABEL)).toBeGreaterThan(-1);
    expect(shown.indexOf(LABEL)).toBeLessThan(shown.indexOf('THIS WEEK'));
  });

  it('opens the search screen with the keyboard up, once per visit', async () => {
    await home();
    const twice = () => act(() => {
      const { onPress } = pressable(tree, LABEL).props;
      onPress({});
      onPress({});
    });
    twice();
    expect(mockPush.mock.calls).toEqual([['/trails?focus=1']]);
    await comeBack();
    twice();
    expect(mockPush).toHaveBeenCalledTimes(2);
  });
});

describe('the week card', () => {
  afterEach(() => jest.useRealTimers());

  it('counts a hike finished after Home first loaded', () => {
    jest.useFakeTimers({ now: new Date(2026, 10, 25, 9) });
    const tree = draw(<WeekHero />);
    expect(text(tree)).toContain('Goal 3,000 ft');
    // The hiker records a hike and comes back an hour later.
    jest.setSystemTime(new Date(2026, 10, 25, 10));
    act(() => {
      useTrailCache.setState({
        logs: [
          {
            id: 'new',
            user_id: 'me',
            trail_id: CATALOG_TRAILS[0].id,
            duration_seconds: 3000,
            created_at: new Date(2026, 10, 25, 9, 55).toISOString(),
            elevation_gain_m: 300,
            distance_km: 4,
          } as never,
        ],
      });
    });
    expect(text(tree)).toContain('of your 3,000 ft goal');
    expect(text(tree)).not.toContain('Goal 3,000 ft');
  });
});

describe('the account strip', () => {
  it('asks a signed-in hiker with no username to pick one', () => {
    mockProfile.session = { user: { id: 'me' } };
    const tree = draw(<SignInStrip />);
    expect(text(tree)).toContain("Pick a username to follow hikers");
    expect(text(tree)).not.toContain('Sign in');
    act(() => pressable(tree, "Pick a username to follow hikers").props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/username');
  });

  it('shows nothing while the profile loads', () => {
    mockProfile.session = { user: { id: 'me' } };
    mockProfile.loading = true;
    expect(text(draw(<SignInStrip />))).toBe('');
  });

  it('offers a retry when the profile fails to load', () => {
    mockProfile.session = { user: { id: 'me' } };
    mockProfile.error = 'offline';
    const tree = draw(<SignInStrip />);
    act(() => pressable(tree, 'Couldn’t load your profile. Try again').props.onPress());
    expect(mockProfile.refetch).toHaveBeenCalled();
  });

  it('shows nothing on a phone with no server (local mode)', () => {
    mockProfile.configured = false;
    expect(text(draw(<SignInStrip />))).toBe('');
  });
});

it('gives the big week number a full Anton line box, so iPhone cannot clip it', () => {
  const tree = draw(<WeekHero />);
  const big = tree.root.findAllByType(Text).find((node) => [node.props.style].flat(3).some((s) => s?.fontSize === 40))!;
  const style = Object.assign({}, ...[big.props.style].flat(3).filter(Boolean));
  expect(style.lineHeight).toBeGreaterThanOrEqual(40 * 1.51);
});
