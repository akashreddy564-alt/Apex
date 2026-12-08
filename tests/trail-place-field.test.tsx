import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text, TextInput } from 'react-native';

import type { Trail } from '@/types/trail';

const mockPushTrail = jest.fn();
jest.mock('@/lib/remoteSync', () => ({ pushTrail: (...args: unknown[]) => mockPushTrail(...args) }));
jest.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ session: { user: { id: 'me' } } }) }));

// eslint-disable-next-line import/first
import { TrailPlaceField } from '@/components/trail/TrailPlaceField';
// eslint-disable-next-line import/first
import { useTrailCache } from '@/stores/trailCache';

const trail: Trail = {
  id: 'trail-1',
  name: 'Back of Si',
  region: 'Your trail',
  distance_km: 4,
  elevation_gain_m: 300,
  peak_elevation_m: 900,
  path: { type: 'LineString', coordinates: [[-121.78, 47.49], [-121.77, 47.5]] },
  elevation_profile: [],
  avg_moving_time_seconds: null,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
  source: 'user',
  owner_id: 'me',
  osm_ref: null,
  shape: null,
  trailhead: [-121.78, 47.49],
};

const mapbox = {
  features: [
    {
      id: 'nb',
      properties: {
        name: 'North Bend',
        place_formatted: 'Washington, United States',
        context: { region: { name: 'Washington', region_code: 'WA' }, country: { name: 'United States', country_code: 'US' } },
      },
    },
  ],
};

const texts = (t: ReactTestRenderer) => t.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));

beforeEach(() => {
  jest.useFakeTimers();
  process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'test-token';
  mockPushTrail.mockReset();
  global.fetch = jest.fn(async () => ({ ok: true, json: async () => mapbox })) as unknown as typeof fetch;
  useTrailCache.setState({ trails: [trail] });
});

afterEach(() => {
  jest.useRealTimers();
});

it('searches as you type, and picking a town saves it on the trail', async () => {
  let t!: ReactTestRenderer;
  act(() => {
    t = create(<TrailPlaceField trail={trail} />);
  });
  expect(texts(t)).toContain('Where is this?');

  act(() => {
    t.root.findByType(TextInput).props.onChangeText('North');
  });
  await act(async () => {
    jest.advanceTimersByTime(300);
  });
  const url = String((global.fetch as jest.Mock).mock.calls[0][0]);
  expect(url).toContain('q=North');
  expect(url).toContain('proximity=-121.78%2C47.49');
  expect(texts(t)).toContain('North Bend, WA');

  const hit = t.root.findAll((n) => n.props.accessibilityLabel === 'North Bend, WA' && typeof n.props.onPress === 'function')[0]!;
  act(() => hit.props.onPress());
  const saved = useTrailCache.getState().trails.find((row) => row.id === 'trail-1')!;
  expect(saved.region).toBe('North Bend, WA');
  expect(mockPushTrail).toHaveBeenCalledWith(expect.objectContaining({ id: 'trail-1', region: 'North Bend, WA' }));
});

it('saves what was typed when nothing matches (offline)', async () => {
  global.fetch = jest.fn(async () => {
    throw new Error('offline');
  }) as unknown as typeof fetch;
  let t!: ReactTestRenderer;
  act(() => {
    t = create(<TrailPlaceField trail={trail} />);
  });
  act(() => {
    t.root.findByType(TextInput).props.onChangeText('  Snoqualmie,  WA ');
  });
  await act(async () => {
    jest.advanceTimersByTime(300);
  });
  const save = t.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function').at(-1)!;
  act(() => save.props.onPress());
  expect(useTrailCache.getState().trails[0]!.region).toBe('Snoqualmie, WA');
});

it('shows nothing on a friend’s trail', () => {
  let t!: ReactTestRenderer;
  act(() => {
    t = create(<TrailPlaceField trail={{ ...trail, owner_id: 'sam' }} />);
  });
  expect(t.toJSON()).toBeNull();
});
