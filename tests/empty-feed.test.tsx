import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Share, Text } from 'react-native';

import type { TrailHit } from '@/lib/trailSearchRules';

// The web view is native; Home only uses it to fetch the map's code.
jest.mock('@/components/search/MapPreload', () => ({ MapPreload: () => null }));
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
let mockFollowing: string[] = [];
let mockPosts: object[] = [];
const mockPeople = [{ id: 'p1', username: 'maya', displayName: 'Maya Chen', avatarPath: null, mutuals: 0, mutualNames: [], followsMe: false, kind: 'school', kindName: 'Georgia Tech' }];
jest.mock('@/hooks/usePeopleYouMayKnow', () => ({ usePeopleYouMayKnow: () => ({ people: mockPeople, loading: false, dismiss: () => {} }) }));
jest.mock('@/hooks/useInviteProgress', () => ({ useInviteToken: () => null, useInviteProgress: () => ({ progress: null, loading: true }) }));
jest.mock('@/components/social/FollowButton', () => ({ FollowButton: () => null }));
jest.mock('@/components/feed/PostCard', () => ({ PostCard: () => null }));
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
jest.mock('@/hooks/useFollows', () => ({ useMyFollowing: () => ({ people: mockFollowing, ids: new Set(mockFollowing), loading: false }), useFollowToggle: () => ({ mutate: () => {} }) }));
jest.mock('@/hooks/useMyRankedTrails', () => ({ useMyRankedTrails: () => new Map() }));
jest.mock('@/hooks/useFeed', () => ({
  useFeed: () => ({ posts: mockPosts, loading: false, refreshing: false, error: null, refetch: () => {}, loadMore: () => {}, loadingMore: false, hasMore: false }),
  useLike: () => () => {},
}));
jest.mock('@/hooks/useGamePosts', () => ({ useGamePosts: () => ({ posts: [], refetch: () => {} }), useGameLike: () => () => {} }));

jest.mock('@/hooks/useWeekendPick', () => ({ useWeekendPick: () => ({ pick: null, weather: null, skip: () => {} }) }));

/* eslint-disable import/first */
import { QueryClientProvider } from '@tanstack/react-query';
import HomeScreen from '@/app/(tabs)/index';
import { queryClient } from '@/lib/queryClient';
import { useRankingStore } from '@/stores/rankingStore';
/* eslint-enable import/first */

let tree: ReactTestRenderer;
const show = () =>
  act(async () => {
    tree = create(
      <QueryClientProvider client={queryClient}>
        <HomeScreen />
      </QueryClientProvider>,
    );
  });
const words = () =>
  tree.root.findAllByType(Text).map((n) => [n.props.children].flat(3).filter((x) => typeof x === 'string' || typeof x === 'number').join('')).join(' | ');
const press = (label: string) =>
  act(async () => {
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!.props.onPress();
  });
const ranked = { id: 'r', user_id: 'me', trail_id: 't', hike_type: 'hike', bucket: 'loved' as const, position: 'a0', comparison_count: 0, updated_at: '', score: 9 };

beforeEach(() => {
  jest.clearAllMocks();
  mockProfile.session = { user: { id: 'me' } };
  mockProfile.profile = { id: 'me', username: 'sam', display_name: 'Sam', avatar_path: null };
  mockKnownPosition.mockResolvedValue(null);
  mockPopularNear.mockResolvedValue([]);
  mockFollowing = [];
  mockPosts = [];
  useRankingStore.setState({ rankings: [] });
});
afterEach(async () => {
  await act(async () => tree.unmount());
  queryClient.clear();
});

it('nothing ranked: starts with hikes you’ve done, and people under it', async () => {
  await show();
  expect(words()).toContain('Start with hikes you’ve done');
  expect(words()).toContain('At Georgia Tech');
  await press('Add past hikes');
  expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/log?past=1');
});

it('ranked but following no one: people to follow', async () => {
  useRankingStore.setState({ rankings: [ranked] });
  await show();
  expect(words()).toContain('Follow a few hikers');
  expect(words()).toContain('Maya Chen');
});

it('following people who haven’t shared: says so and offers an invite', async () => {
  useRankingStore.setState({ rankings: [ranked] });
  mockFollowing = ['a', 'b'];
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
  await show();
  expect(words()).toContain('The 2 hikers you follow haven’t shared a hike yet.');
  await press('Invite a friend');
  expect(share).toHaveBeenCalled();
});

it('suggests people between posts until you follow five', async () => {
  mockPosts = [{ id: '1', createdAt: '2026-12-01T00:00:00Z' }];
  await show();
  expect(words()).toContain('Hikers to follow');
  await act(async () => tree.unmount());
  mockFollowing = ['a', 'b', 'c', 'd', 'e'];
  await show();
  expect(words()).not.toContain('Hikers to follow');
});
