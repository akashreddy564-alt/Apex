import { act, create } from 'react-test-renderer';

/* eslint-disable @typescript-eslint/no-explicit-any */
const mockSeen: Record<string, any> = {};
const mockPushPost = jest.fn();
jest.mock('@/hooks/useInviteProgress', () => ({ useFlyoverAccess: () => ({ access: 'open' }) }));
jest.mock('@/lib/remoteSync', () => ({
  deleteLog: jest.fn(), holdPosts: jest.fn(), pushLog: jest.fn(), pushTrail: jest.fn(),
  pushPost: (id: string) => mockPushPost(id),
}));
const mockStart = jest.fn();
const mockSetParams = jest.fn();
let mockParams: Record<string, string> = {};
const mockNavigation = { setOptions: jest.fn(), setParams: mockSetParams };
const mockRouter = { push: jest.fn() };
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    useLocalSearchParams: () => mockParams,
    useNavigation: () => mockNavigation,
    useRouter: () => mockRouter,
    useIsFocused: () => true,
    useFocusEffect: (cb: () => void) => useEffect(cb, [cb]),
    useScrollToTop: () => undefined,
  };
});
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
const mockLocation = { message: null };
jest.mock('@/hooks/useLiveLocation', () => ({ useLiveLocation: () => mockLocation }));
jest.mock('@/hooks/useProfile', () => ({ useMyProfile: () => ({ profile: null }) }));
jest.mock('@/components/log/RecordSession', () => ({ RecordSession: () => null }));
jest.mock('@/components/ranking/RankingsList', () => ({ RankingsList: (props: object) => { mockSeen.list = props; return null; } }));
jest.mock('@/components/ranking/PairwiseModal', () => ({ PairwiseModal: (props: object) => { mockSeen.modal = props; return null; } }));
jest.mock('@/components/log/PastHikeSheet', () => ({ PastHikeSheet: (props: object) => { mockSeen.past = props; return null; } }));
jest.mock('@/components/log/PastBacklogSheet', () => ({ PastBacklogSheet: () => null }));
jest.mock('@/components/log/TrailAssignSheet', () => ({ TrailAssignSheet: () => null }));
jest.mock('@/components/log/LogHeader', () => ({ LogHeader: () => null }));
const base = {
  isPaused: false,
  hydrated: true,
  start: mockStart,
  tick: jest.fn(),
  pause: jest.fn(),
  resume: jest.fn(),
  dismissRecovery: jest.fn(),
  elapsedSeconds: 0,
  totalSeconds: 0,
  distanceM: 0,
  elevationGainM: 0,
  elevationLossM: 0,
  currentElevationM: null,
  savedAt: null,
};
const mockIdle = { ...base, isTracking: false, session: null };
const mockBusy = { ...base, isTracking: true, session: { trailId: 'other', points: [] } };
let mockTracker: typeof mockIdle | typeof mockBusy = mockIdle;
jest.mock('@/hooks/useTrailSights', () => ({ useTrailSights: () => ({ data: undefined }) }));
jest.mock('@/hooks/useTrailTracker', () => ({ useTrailTracker: () => mockTracker }));

import LogScreen from '@/app/(tabs)/log';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTrailCache } from '@/stores/trailCache';


it('ranking an older hike, or closing out of it, never posts it', async () => {
  const trail = useTrailCache.getState().trails[0]!;
  useTrailCache.setState({
    logs: [{ id: 'old', user_id: 'me', trail_id: trail.id, duration_seconds: 60, photos: [], notes: null, recorded_path: null, created_at: '2025-01-01T00:00:00.000Z' }],
  });
  let tree!: ReturnType<typeof create>;
  await act(async () => { tree = create(<LogScreen />); });
  await act(async () => { mockSeen.list.onRank({ trailId: trail.id, logId: 'old' }); });
  expect(mockSeen.modal.logId).toBe('old');
  expect(mockSeen.modal.details).toBe(true);
  act(() => mockSeen.modal.onRanked());
  act(() => mockSeen.modal.onClose());
  expect(mockPushPost).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it('an older hike shown on the feed again posts once, after it is ranked', async () => {
  const trail = useTrailCache.getState().trails[0]!;
  useTrailCache.setState({
    logs: [{ id: 'old', user_id: 'me', trail_id: trail.id, duration_seconds: 60, photos: [], notes: null, recorded_path: null, created_at: '2025-01-01T00:00:00.000Z' }],
  });
  mockPushPost.mockClear();
  let tree!: ReturnType<typeof create>;
  await act(async () => { tree = create(<LogScreen />); });
  await act(async () => { mockSeen.list.onRank({ trailId: trail.id, logId: 'old' }); });
  act(() => { mockSeen.modal.onUnhide('old'); mockSeen.modal.onUnhide('old'); });
  expect(mockPushPost).not.toHaveBeenCalled();
  act(() => mockSeen.modal.onRanked());
  act(() => mockSeen.modal.onClose());
  expect(mockPushPost.mock.calls).toEqual([['old']]);
  act(() => tree.unmount());
});
