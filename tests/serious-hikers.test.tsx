import { Share, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { Trail } from '@/types/trail';

let mockQueries: Record<string, { data?: unknown; isError?: boolean }> = {};
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({ data: undefined, isError: false, ...mockQueries[queryKey[0]] }),
}));
jest.mock('@/hooks/useTrailSights', () => ({ useTrailSights: () => ({ data: [{ name: 'Mirror Lake', kind: 'lake', atM: 600 }] }) }));
let mockAccess = 'full';
const mockAsk = jest.fn(() => Promise.resolve('full'));
jest.mock('@/lib/nudgeScheduler', () => ({ notificationAccess: () => Promise.resolve(mockAccess), askForFullAccess: () => mockAsk() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { GuideNotes, GuidePanel, OffTrailBanner } from '@/components/log/GuidePanel';
import { MileByMile } from '@/components/trail/MileByMile';
import { TakeItWithYou } from '@/components/trail/TakeItWithYou';
import { TopWeather } from '@/components/trail/TopWeather';
import { WeatherAlerts } from '@/components/trail/WeatherAlerts';

const render = (node: React.ReactElement) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(node);
  });
  return tree;
};
const flat = (kids: unknown): string =>
  Array.isArray(kids) ? kids.map(flat).join('') : typeof kids === 'string' || typeof kids === 'number' ? String(kids) : kids && typeof kids === 'object' && 'props' in kids ? flat((kids as { props: { children?: unknown } }).props.children) : '';
const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((n) => flat(n.props.children)).join(' | ');
const press = async (tree: ReactTestRenderer, label: string) => {
  await act(async () => {
    tree.root.find((n) => (n.props.accessibilityLabel === label || flat(n.props.children) === label) && typeof n.props.onPress === 'function').props.onPress();
  });
};

const trail = {
  id: 't', name: 'Test Ridge', region: 'Lone Pine, CA', source: 'catalog', osm_ref: 'way/1', distance_km: 2.2, elevation_gain_m: 400, peak_elevation_m: 1400,
  path: { type: 'LineString', coordinates: [[-118, 36], [-118, 36.02]] },
  elevation_profile: [{ distance_m: 0, elevation_m: 1000 }, { distance_m: 2200, elevation_m: 1400 }],
  avg_moving_time_seconds: null, created_at: '', updated_at: '',
} as unknown as Trail;

beforeEach(() => {
  mockQueries = {};
});
afterEach(() => jest.restoreAllMocks());

describe('alerts', () => {
  const points = [{ lat: 36, lon: -118 }];
  it('never lets a failed check read as all clear', () => {
    mockQueries = { weatherAlerts: { isError: true } };
    expect(texts(render(<WeatherAlerts points={points} />))).toMatch(/Couldn’t check for weather alerts/);
    mockQueries = {};
    expect(render(<WeatherAlerts points={points} />).toJSON()).toBeNull();
    mockQueries = { weatherAlerts: { data: 'elsewhere' } };
    expect(render(<WeatherAlerts points={points} />).toJSON()).toBeNull();
  });
  it('shows what is in force', () => {
    mockQueries = { weatherAlerts: { data: [{ id: 'a', event: 'Winter Storm Warning', severity: 3, until: '2026-12-25T01:00:00-08:00' }] } };
    expect(texts(render(<WeatherAlerts points={points} />))).toMatch(/Winter Storm Warning \| Until Fri 1:00 am/);
  });
});

it('shows the cold and wind at the top, and warns when that forecast is missing', () => {
  const top = { lat: 36.58, lon: -118.29, elevationM: 4413 };
  mockQueries = { topForecast: { data: [{ date: '2026-12-23', highF: 6.6, lowF: -8.4, feelsLowF: -24.1, windMph: 54.2, snowIn: 0 }] } };
  expect(texts(render(<TopWeather top={top} />))).toMatch(/14,478 ft.*7° −8°.*Feels −24°.*54 mph wind/);
  mockQueries = { topForecast: { isError: true } };
  expect(texts(render(<TopWeather top={top} />))).toMatch(/colder and windier/);
});

it('lists each mile, and nothing for a short walk', () => {
  const profile = Array.from({ length: 31 }, (_, i) => ({ distance_m: i * 160.9344, elevation_m: 1000 + (i <= 10 ? 0 : (i - 10) * 15) }));
  expect(texts(render(<MileByMile profile={profile} fromLowEnd />))).toMatch(/Mile 2 is the hardest: 490 ft/);
  expect(render(<MileByMile profile={profile.slice(0, 10)} fromLowEnd />).toJSON()).toBeNull();
});

describe('your plan for someone at home', () => {
  it('never sends a hiker to another app', () => {
    const tree = render(<TakeItWithYou trail={trail} distanceKm={4.4} gainM={400} seconds={7200} />);
    expect(texts(tree)).not.toMatch(/GPX|watch|app/i);
    expect(texts(tree)).toMatch(/Share plan/);
  });
  it('asks when you’ll be back where the walking time isn’t known', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    share.mockClear();
    const tree = render(<TakeItWithYou trail={{ ...trail, osm_ref: 'park/way/1' }} distanceKm={null} gainM={null} seconds={null} />);
    await press(tree, 'Share your plan with someone');
    await press(tree, 'Back later');
    await act(async () => {
      tree.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function').at(-1)!.props.onPress();
    });
    expect((share.mock.calls[0][0] as { message: string }).message).toMatch(/Back by: .* 11:30 am/);
  });
  it('sends exactly the text it showed', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    const tree = render(<TakeItWithYou trail={trail} distanceKm={4.4} gainM={400} seconds={7200} />);
    await press(tree, 'Share your plan with someone');
    await press(tree, 'Start later');
    await act(async () => {
      tree.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function').at(-1)!.props.onPress();
    });
    const { message } = share.mock.calls[0][0] as { message: string };
    expect(message).toMatch(/7:30 am/);
    expect(message).toMatch(/Expected finish: about .* 9:30 am/);
    expect(texts(tree)).toContain(message);
  });
});

it('says what is left, or why it cannot', () => {
  const none = { left: null, next: null, off: null, toTrail: null };
  expect(texts(render(<GuidePanel view={{ ...none, status: 'waiting' }} />))).toMatch(/once you’re on the trail/);
  expect(texts(render(<GuidePanel view={{ ...none, status: 'waiting', toTrail: { distanceM: 300, toward: 'north' } }} />))).toMatch(/^The trail is 980 ft north of you\./);
  expect(texts(render(<GuidePanel view={{ ...none, status: 'on', next: { name: 'Mirror Lake', distanceM: 1770, climbM: 143 }, left: { label: 'To the end of the trail', distanceM: 12_200, climbM: 1393 } }} />))).toMatch(/Next: Mirror Lake \| 1\.1 mi \| 469 ft climb.*To the end of the trail \| 7\.6 mi/);
  expect(texts(render(<OffTrailBanner off={{ distanceM: 64, toward: 'northwest' }} />))).toBe('You’re 210 ft off the trail | The trail is northwest of you.');
});

it('says when a warning can’t be heard, and lets you stop warnings and bring them back', async () => {
  const settle = () => act(async () => undefined);
  const back = jest.fn();
  mockAccess = 'full';
  const fine = render(<GuideNotes muted={false} onUnmute={back} />);
  await settle();
  expect(fine.toJSON()).toBeNull();
  mockAccess = 'undecided';
  const quiet = render(<GuideNotes muted={false} onUnmute={back} />);
  await settle();
  await press(quiet, 'You won’t hear off-trail warnings with your phone locked. Turn on notifications');
  expect(mockAsk).toHaveBeenCalled();
  expect(quiet.toJSON()).toBeNull();
  await press(render(<GuideNotes muted onUnmute={back} />), 'Off-trail warnings are off for this hike. Turn on');
  expect(back).toHaveBeenCalled();
  const stop = jest.fn();
  await press(render(<OffTrailBanner off={{ distanceM: 64, toward: 'north' }} onStop={stop} />), 'Stop off-trail warnings for this hike');
  expect(stop).toHaveBeenCalled();
});
