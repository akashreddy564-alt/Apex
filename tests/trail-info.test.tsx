import { Linking } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { Trail } from '@/types/trail';

let mockStats: unknown = null;
let mockDays: unknown[] = [];
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) =>
    queryKey[0] === 'trailHikerStats'
      ? { data: mockStats }
      : { data: queryKey[0] === 'trailForecast' ? mockDays : undefined, isError: false },
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

/* eslint-disable @typescript-eslint/no-require-imports */
const { TrailInfo } = require('@/components/trail/TrailInfo') as typeof import('@/components/trail/TrailInfo');
/* eslint-enable @typescript-eslint/no-require-imports */

const trail = {
  id: 't1',
  name: 'Angels Landing',
  region: 'Zion, UT',
  distance_km: 1.1,
  elevation_gain_m: 9,
  peak_elevation_m: null,
  path: { type: 'LineString', coordinates: [[-112.95, 37.26]] },
  elevation_profile: [],
  avg_moving_time_seconds: null,
  created_at: '',
  updated_at: '',
  shape: 'out-and-back',
  trailhead: [-112.95, 37.26],
} as unknown as Trail;

const texts = (tree: ReactTestRenderer) =>
  tree.root
    .findAll((n) => typeof n.type === 'string' && n.type === 'Text')
    .map((n) => [n.props.children].flat().join(''))
    .join(' | ');

it('shows directions, hikers, daylight and weather, never the catalog numbers', () => {
  mockStats = { hikers: 5, distanceKm: 8.7, gainM: 480, seconds: 4 * 3600 };
  mockDays = [
    { date: '2026-12-11', highF: 48, lowF: 30, precipPct: 10, code: 1, sunrise: '07:38', sunset: '17:10' },
    { date: '2026-12-12', highF: 51, lowF: 33, precipPct: 60, code: 61, sunrise: '07:39', sunset: '17:10' },
  ];
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<TrailInfo trail={trail} />);
  });
  const all = texts(tree);
  expect(all).toContain('Directions');
  expect(all).toContain('5.4 mi');
  expect(all).toContain('From 5 hikers');
  expect(all).toContain('Sunset 5:10 pm');
  expect(all).toContain('Start by 1:00 pm');
  expect(all).toContain('Rain');
  expect(all).not.toContain('0.7 mi');
});

it('hides the hikers row until there are numbers', () => {
  mockStats = { hikers: 2, distanceKm: null, gainM: null, seconds: null };
  mockDays = [];
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<TrailInfo trail={trail} />);
  });
  expect(texts(tree)).not.toContain('Apex hikers');
  expect(texts(tree)).toContain('Directions');
});

it('works out the latest start from the walking time, or says the hike won’t fit', () => {
  mockStats = null;
  mockDays = [{ date: '2026-12-11', highF: 48, lowF: 30, precipPct: 10, code: 1, sunrise: '07:38', sunset: '17:10' }];
  const show = (seconds: number) => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<TrailInfo trail={trail} seconds={seconds} />);
    });
    return texts(tree);
  };
  expect(show(4 * 3600)).toContain('Start by 1:00 pm');
  expect(show(12 * 3600)).toContain('longer than today’s daylight');
});

it('directions: Google Maps to the trail by name, Apple Maps to its start', () => {
  mockStats = null;
  mockDays = [];
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<TrailInfo trail={{ ...trail, name: 'Vickery Creek Trail', region: 'Roswell, GA' }} />);
  });
  const press = (label: RegExp) =>
    act(() => tree.root.findAll((n) => label.test(n.props.accessibilityLabel ?? '') && typeof n.props.onPress === 'function')[0]!.props.onPress({}));
  press(/^Directions/);
  press(/^Google Maps\. To Vickery Creek Trail, Roswell, GA/);
  press(/^Directions/);
  press(/^Apple Maps/);
  expect(open.mock.calls.map(([url]) => url)).toEqual([
    expect.stringContaining('google.com/maps/dir/?api=1&destination=Vickery%20Creek%20Trail'),
    expect.stringContaining('maps.apple.com/?daddr='),
  ]);
});
