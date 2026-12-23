import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

import { MOCK_TRAILS } from '@/data/mockTrails';
import { CATALOG_TRAILS } from '@/lib/catalog';

jest.mock('react-native-gesture-handler', () => {
  require('react-native-gesture-handler/jestSetup');
  return jest.requireActual('react-native-gesture-handler');
});

const mockPush = jest.fn();
const mockDismissTo = jest.fn();
let mockId = '';
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: mockId }),
  useRouter: () => ({ push: mockPush, dismissTo: mockDismissTo }),
  useIsFocused: () => true,
}));

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

// Skia has no jest runtime; the full map is not under test here.
jest.mock('@/components/trail/TrailMap', () => ({ TrailMap: () => null }));

// Friends' rankings come from the server; covered in trail-rankings.test.tsx.
jest.mock('@/components/trail/TrailRankings', () => ({ TrailRankings: () => null }));
jest.mock('@/components/trail/TrailConditions', () => ({ TrailConditions: () => null }));
let mockDaySeconds: number | null = null;
jest.mock('@/components/trail/TrailInfo', () => ({
  TrailInfo: ({ seconds }: { seconds: number | null }) => {
    mockDaySeconds = seconds;
    return null;
  },
}));
jest.mock('@/components/trail/TrailSights', () => ({ TrailSights: () => null }));
let mockAccess = 'open';
jest.mock('@/hooks/useInviteProgress', () => ({ useFlyoverAccess: () => ({ access: mockAccess }) }));
jest.mock('@/hooks/useTrailSights', () => ({ useTrailSights: () => ({ data: [] }) }));
jest.mock('@/hooks/useHikerStats', () => ({ useHikerStats: () => ({ data: null }) }));

const server = (id: string, osm_ref: string | null) => ({
  id,
  name: id,
  region: 'Johns Creek, GA',
  source: 'catalog' as const,
  osm_ref,
  shape: null,
  distance_km: 1.16,
  elevation_gain_m: 0,
  peak_elevation_m: 300,
  avg_moving_time_seconds: null,
  created_at: '',
  updated_at: '',
  path: { type: 'LineString' as const, coordinates: [[-84.1, 34.1], [-84.1, 34.11]] as [number, number][] },
  elevation_profile: [{ distance_m: 0, elevation_m: 300 }, { distance_m: 1160, elevation_m: 300 }],
});
const mockTrails = [...CATALOG_TRAILS, ...MOCK_TRAILS, server('park-trail', 'park/way/1'), server('line-trail', 'way/1'), server('mystery-trail', null)];
let mockLogs: unknown[] = [];
jest.mock('@/stores/trailCache', () => {
  const state = () => ({
    trails: mockTrails,
    logs: mockLogs,
    getTrail: (id: string) => mockTrails.find((t) => t.id === id),
  });
  return { useTrailCache: (select: (s: unknown) => unknown) => select(state()) };
});

let mockTracking = false;
let mockHydrated = true;
jest.mock('@/hooks/useTrailTracker', () => ({
  useTrailTracker: () => ({ isTracking: mockTracking, hydrated: mockHydrated }),
}));

import TrailDetailScreen from '@/app/trail/[id]';
import { usePendingStart } from '@/stores/pendingStart';

const ANGELS = '63cfe6e0-2d47-4a81-b087-a146d1fd9a4f';

function render(id: string): ReactTestRenderer {
  mockId = id;
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<TrailDetailScreen />);
  });
  return tree;
}

const texts = (t: ReactTestRenderer) =>
  t.root.findAllByType(Text).map((n) => {
    const kids = n.props.children;
    return Array.isArray(kids) ? kids.join('') : String(kids ?? '');
  });

const slider = (t: ReactTestRenderer) =>
  t.root.findAll((n) => n.props.accessibilityLabel === 'Start this hike' && typeof n.type === 'string');

beforeEach(() => {
  mockPush.mockClear();
  mockDismissTo.mockClear();
  mockTracking = false;
  mockHydrated = true;
  mockLogs = [];
  mockAccess = 'open';
});

describe('Trail detail', () => {
  it('shows a catalog trail’s flags as chips and its route sentence', () => {
    const all = texts(render(ANGELS));
    expect(all).toEqual(expect.arrayContaining(['Permit required', 'Chains section', 'Unranked']));
    expect(all.some((s) => s.startsWith('From The Grotto up the sandy West Rim Trail'))).toBe(true);
    expect(all).toEqual(expect.arrayContaining(['Zion, UT · Out and back']));
  });

  it('renders a trail with no profile without a scrubber', () => {
    const t = render('trail-unmapped');
    expect(texts(t)).toEqual(expect.arrayContaining(['Unmapped Spur']));
    expect(t.root.findAll((n) => n.props.accessibilityRole === 'adjustable')).toHaveLength(0);
  });

  it('leaves an in-app start request and opens Log, with no URL param', () => {
    const t = render(ANGELS);
    const [node] = slider(t);
    act(() => node.props.onAccessibilityAction({ nativeEvent: { actionName: 'activate' } }));
    // Pops back to the tabs under Trail detail rather than pushing a second tab navigator.
    expect(mockDismissTo).toHaveBeenCalledWith('/log');
    expect(mockPush).not.toHaveBeenCalled();
    expect(usePendingStart.getState().take()).toBe(ANGELS);
  });

  it('holds the slider back until the saved hike has been read', () => {
    mockHydrated = false;
    expect(slider(render(ANGELS))).toHaveLength(0);
    mockHydrated = true;
    expect(slider(render(ANGELS)).length).toBeGreaterThan(0);
  });

  const hike = (distance_km: number, elevation_gain_m: number, trail_id = ANGELS) => [
    { id: 'h1', user_id: 'me', trail_id, created_at: '2026-11-20T15:00:00Z', duration_seconds: 14000, distance_km, elevation_gain_m, photos: [] },
  ];
  const bars = (t: ReactTestRenderer) =>
    t.root
      .findAll((n) => n.props.accessibilityRole === 'progressbar' && typeof n.type === 'string')
      .map((n) => n.props.accessibilityLabel);
  const figures = (t: ReactTestRenderer) =>
    t.root
      .findAll((n) => typeof n.type === 'string' && /^(Length|Climb|Walking time|Time), /.test(n.props.accessibilityLabel ?? ''))
      .map((n) => n.props.accessibilityLabel);

  it('rates a trail you haven’t hiked, with its length, climb and time', () => {
    const t = render(ANGELS);
    expect(bars(t)).toEqual(['Difficulty: Moderately strenuous']);
    expect(figures(t)).toEqual(['Length, 5.6 mi', 'Climb, 1,942 ft', 'Walking time, 4h 15m']);
    // Already the whole hike, so nothing to switch.
    expect(texts(t)).not.toContain('One way');
  });

  it('keeps the difficulty reasons reachable by screen readers', () => {
    const reasons = render(ANGELS).root.findAllByType(Text).filter((n) => {
      const kids = n.props.children;
      return typeof kids === 'string' && /^(feet of climb per mile|at the highest point)/.test(kids);
    });
    expect(reasons).toHaveLength(2);
    for (const node of reasons) {
      // No ancestor merges it into one labelled element.
      for (let p = node.parent; p; p = p.parent) {
        expect(Boolean(p.props.accessible && p.props.accessibilityLabel)).toBe(false);
      }
    }
  });

  it('a short walk on a hard trail doesn’t change the trail’s rating; your hike gets its own', () => {
    mockLogs = hike(3.22, 20);
    const t = render(ANGELS);
    expect(bars(t)).toEqual(['Difficulty: Moderately strenuous']);
    expect(texts(t)).toContain('YOUR HIKE');
    expect(t.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === 'Difficulty, Easiest').length).toBe(1);
  });

  it('switches a one-way line between there and back and one way', () => {
    const t = render('line-trail');
    expect(figures(t)[0]).toBe('Length, 1.4 mi');
    const thereAndBack = mockDaySeconds;
    const [oneWay] = t.root.findAll((n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function').slice(-1);
    act(() => oneWay.props.onPress());
    expect(figures(t)[0]).toBe('Length, 0.7 mi');
    // "Start by" still counts the walk back.
    expect(mockDaySeconds).toBe(thereAndBack);
    expect(mockDaySeconds).toBeGreaterThan(0);
  });

  it.each(['park-trail', 'mystery-trail'])('never shows the catalog’s numbers for %s', (id) => {
    const t = render(id);
    expect(texts(t)).toContain('No rating here yet');
    expect(bars(t)).toEqual([]);
    expect(figures(t)).toEqual([]);
    expect(texts(t).some((s) => s.includes('0.7 mi') || s.includes('1.4 mi'))).toBe(false);
  });

  it('rates a park from your own hike, once', () => {
    mockLogs = hike(5, 30, 'park-trail');
    const t = render('park-trail');
    expect(bars(t)).toEqual(['Difficulty: Easiest']);
    expect(figures(t)[0]).toBe('Length, 3.1 mi');
    expect(texts(t)).not.toContain('DIFFICULTY');
  });

  it('hides the slider while a hike is recording', () => {
    mockTracking = true;
    expect(slider(render(ANGELS))).toHaveLength(0);
  });

  it('offers the flyover of your last recorded hike on that trail', () => {
    expect(texts(render(ANGELS))).not.toContain('Play flyover');
    mockLogs = [
      {
        id: 'log-1',
        user_id: 'u',
        trail_id: ANGELS,
        duration_seconds: 3600,
        photos: [],
        notes: null,
        created_at: '2026-11-20T10:00:00Z',
        recorded_path: { type: 'LineString', coordinates: [[-112.95, 37.26], [-112.94, 37.27]] },
      },
    ];
    const tree = render(ANGELS);
    expect(texts(tree)).toContain('Play flyover');
    const button = tree.root.find((n) => n.props.accessibilityLabel === 'Play the flyover of your last hike here' && typeof n.props.onPress === 'function');
    act(() => button.props.onPress());
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/flyover/[logId]', params: { logId: 'log-1' } });

    mockAccess = 'locked';
    const locked = texts(render(ANGELS));
    expect(locked).toContain('Unlock flyovers');
    expect(locked).not.toContain('Play flyover');
  });
});
