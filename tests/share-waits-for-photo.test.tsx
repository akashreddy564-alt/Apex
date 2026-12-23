import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { HikeShareView } from '@/components/share/HikeShareView';
import { useTrailCache } from '@/stores/trailCache';

jest.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockImage: { props: Record<string, () => void> } = { props: {} };
jest.mock('expo-image', () => ({ Image: (props: Record<string, () => void>) => { mockImage.props = props; return null; } }));
const mockShare = jest.fn(async (..._args: unknown[]) => 'shared');
jest.mock('@/components/daily/shareCardImage', () => ({ shareCardImage: (...args: unknown[]) => mockShare(...args) }));

const tick = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
const press = (tree: ReactTestRenderer) =>
  act(() => tree.root.findAll((n) => n.props.accessibilityLabel === 'Share image' && typeof n.props.onPress === 'function')[0]!.props.onPress());

let tree!: ReactTestRenderer;
beforeEach(() => {
  jest.useFakeTimers();
  mockShare.mockClear();
  const trail = useTrailCache.getState().trails[0]!;
  useTrailCache.setState({
    logs: [{ id: 'l1', user_id: 'me', trail_id: trail.id, duration_seconds: 600, photos: ['file:///a.jpg'], notes: null, recorded_path: null, created_at: '2026-12-21T22:00:00.000Z' }],
  });
  act(() => { tree = create(<HikeShareView logId="l1" headerHeight={56} header={null} />); });
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

it('waits for the photo to be on the poster before making the picture', async () => {
  press(tree);
  await tick(1000);
  expect(mockShare).not.toHaveBeenCalled();
  act(() => mockImage.props.onDisplay!());
  await tick(200);
  expect(mockShare).toHaveBeenCalledTimes(1);
});

it('says so instead of sharing a poster with a hole when the photo will not load', async () => {
  press(tree);
  act(() => mockImage.props.onError!());
  await tick(200);
  expect(mockShare).not.toHaveBeenCalled();
  expect(JSON.stringify(tree.toJSON())).toContain('Your photo didn’t load');
});

it('does not wait forever', async () => {
  press(tree);
  await tick(9000);
  expect(mockShare).not.toHaveBeenCalled();
  expect(JSON.stringify(tree.toJSON())).toContain('Your photo didn’t load');
});

it('loads the photo again when Share is tapped after it failed', async () => {
  press(tree);
  act(() => mockImage.props.onError!());
  await tick(200);
  press(tree);
  await tick(200);
  expect(mockShare).not.toHaveBeenCalled();
  act(() => mockImage.props.onDisplay!());
  await tick(200);
  expect(mockShare).toHaveBeenCalledTimes(1);
});
