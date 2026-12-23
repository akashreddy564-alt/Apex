import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Share, Text } from 'react-native';

import FlyoverScreen from '@/app/flyover/[logId]';
import { HikeShareView } from '@/components/share/HikeShareView';
import { useTrailCache } from '@/stores/trailCache';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ logId: 'l1' }),
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));

const mockPlayer = jest.fn((_props: unknown) => null);
jest.mock('@/components/flyover/FlyoverView', () => ({ FlyoverView: (props: unknown) => mockPlayer(props) }));
jest.mock('@/lib/flyover/page', () => ({ flyoverHtml: () => '<html></html>' }));

const mockRetry = jest.fn();
let mockState = { counted: 0, pending: 0, access: 'locked' };
jest.mock('@/hooks/useInviteProgress', () => ({
  useFlyoverAccess: () => ({ access: mockState.access, progress: { ...mockState, invitedBy: null }, retry: mockRetry }),
  useInviteProgress: () => ({ progress: { ...mockState, invitedBy: null }, loading: false }),
  useInviteToken: () => null,
}));
let mockProfile: { id: string; username: string } | null = null;
jest.mock('@/hooks/useProfile', () => ({ useMyProfile: () => ({ profile: mockProfile, session: mockProfile ? {} : null, loading: false }) }));

const words = (t: ReactTestRenderer) => t.root.findAllByType(Text).map((n) => [n.props.children].flat(3).join('')).join(' | ');
const button = (t: ReactTestRenderer, label: string) =>
  t.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];

let tree!: ReactTestRenderer;
const show = (el: React.ReactElement) => act(() => { tree = create(el); });

beforeEach(() => {
  jest.useFakeTimers();
  mockPush.mockClear();
  mockPlayer.mockClear();
  mockRetry.mockClear();
  mockProfile = { id: 'me', username: 'goat' };
  const trail = useTrailCache.getState().trails[0]!;
  useTrailCache.setState({
    logs: [{
      id: 'l1', user_id: 'me', trail_id: trail.id, duration_seconds: 3600, photos: [], notes: null, created_at: '2026-12-21T22:00:00.000Z',
      recorded_path: { type: 'LineString', coordinates: [[-112.95, 37.26, 1200], [-112.94, 37.27, 1300], [-112.93, 37.27, 1400]] },
    }],
  });
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

describe('the flyover screen', () => {
  it('never plays while locked, and offers your invite link', () => {
    mockState = { counted: 0, pending: 0, access: 'locked' };
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    show(<FlyoverScreen />);
    expect(mockPlayer).not.toHaveBeenCalled();
    expect(words(tree)).toContain('Invite a friend to see your flyover');
    act(() => button(tree, 'Invite a friend')!.props.onPress());
    expect(share.mock.calls[0]![0]).toMatchObject({ message: expect.stringContaining('/i/me') });
  });

  it('says a friend who joined still has to hike', () => {
    mockState = { counted: 0, pending: 1, access: 'locked' };
    show(<FlyoverScreen />);
    expect(words(tree)).toContain('A friend has joined. Flyovers unlock when they record their first hike.');
  });

  it('sends someone signed out to Add friends, which asks them to sign in', () => {
    mockState = { counted: 0, pending: 0, access: 'locked' };
    mockProfile = null;
    show(<FlyoverScreen />);
    act(() => button(tree, 'Sign in to invite')!.props.onPress());
    expect(mockPush).toHaveBeenCalledWith('/add-friends');
  });

  it('neither plays nor asks for an invite before the count is known', () => {
    mockState = { counted: 0, pending: 0, access: 'checking' };
    show(<FlyoverScreen />);
    expect(mockPlayer).not.toHaveBeenCalled();
    expect(words(tree)).not.toContain('Invite');
  });

  it('offers a retry when the count could not be read', () => {
    mockState = { counted: 0, pending: 0, access: 'failed' };
    show(<FlyoverScreen />);
    act(() => button(tree, 'Try again')!.props.onPress());
    expect(mockRetry).toHaveBeenCalledTimes(1);
    expect(mockPlayer).not.toHaveBeenCalled();
  });

  it('is past the lock once a friend has hiked', () => {
    mockState = { counted: 1, pending: 0, access: 'open' };
    show(<FlyoverScreen />);
    expect(words(tree)).not.toContain('Invite a friend');
  });
});

describe('the share step after a hike', () => {
  const step = (locked: boolean, onFlyover = jest.fn()) => {
    show(<HikeShareView logId="l1" header={null} onFlyover={onFlyover} flyoverLocked={locked} onDone={jest.fn()} />);
    return onFlyover;
  };
  it('asks for an invite while locked', () => {
    const open = step(true);
    expect(button(tree, 'Flyover video')).toBeUndefined();
    expect(button(tree, 'Done')).toBeDefined();
    act(() => button(tree, 'Invite a friend to see your flyover')!.props.onPress());
    expect(open).toHaveBeenCalledTimes(1);
  });
  it('offers the video once unlocked', () => {
    step(false);
    expect(button(tree, 'Flyover video')).toBeDefined();
    expect(button(tree, 'Invite a friend to see your flyover')).toBeUndefined();
  });
});
