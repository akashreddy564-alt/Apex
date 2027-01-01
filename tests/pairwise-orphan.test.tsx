import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

import { LOADER_TIMEOUT_MS, PairwiseModal } from '@/components/ranking/PairwiseModal';
import { useTrailComparison, type UseTrailComparisonResult } from '@/hooks/useTrailComparison';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';

jest.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

function ranking(trailId: string, position: string) {
  return {
    id: `r-${trailId}`,
    user_id: 'me',
    trail_id: trailId,
    hike_type: 'hike',
    bucket: 'loved' as const,
    position,
    score: 0,
    comparison_count: 0,
    updated_at: '',
  };
}

let comparison!: UseTrailComparisonResult;
let closed = 0;
const client = new QueryClient();

function Harness() {
  comparison = useTrailComparison();
  return (
    <QueryClientProvider client={client}>
      <PairwiseModal visible comparison={comparison} onClose={() => (closed += 1)} />
    </QueryClientProvider>
  );
}

function texts(tree: ReactTestRenderer): string[] {
  return tree.root.findAllByType(Text).map((n) => String([n.props.children].flat().join('')));
}

beforeEach(() => {
  jest.useFakeTimers();
  closed = 0;
});

afterEach(() => {
  jest.useRealTimers();
});

it('never shows the loader when a bucket holds an orphan ranking beside a real one', () => {
  const [challenger, real] = useTrailCache.getState().trails;
  expect(challenger && real).toBeTruthy();
  // The orphan sorts first, so the binary search would probe it before the real trail.
  act(() => {
    useRankingStore
      .getState()
      .setRankings([ranking('orphan-trail-not-cached', 'a0'), ranking(real!.id, 'a1')]);
  });

  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<Harness />);
  });
  act(() => comparison.start(challenger!.id));
  act(() => comparison.pickBucket('loved'));

  expect(texts(tree)).not.toContain('Preparing comparison');
  expect(texts(tree)).toContain('Which hike was better?');
  expect(comparison.round?.opponent.id).toBe(real!.id);
});

it('places directly when every ranking in the bucket is an orphan', () => {
  const [challenger] = useTrailCache.getState().trails;
  act(() => {
    useRankingStore
      .getState()
      .setRankings([ranking('orphan-a', 'a0'), ranking('orphan-b', 'a1')]);
  });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<Harness />);
  });
  act(() => comparison.start(challenger!.id));
  act(() => comparison.pickBucket('loved'));

  expect(comparison.phase).toBe('preview');
  expect(texts(tree)).not.toContain('Preparing comparison');
});

it('closes a lingering loader with Cancel or after the fallback', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<Harness />);
  });
  // A compare phase with no buildable round: the state that used to hang.
  const stuck = (): UseTrailComparisonResult => ({
    ...comparison,
    phase: 'compare',
    round: null,
    preview: null,
  });
  act(() => {
    tree.update(<PairwiseModal visible comparison={stuck()} onClose={() => (closed += 1)} />);
  });
  expect(texts(tree)).toContain('Preparing comparison');
  const cancel = tree.root.findAll(
    (n) => n.props.accessibilityLabel === 'Cancel' && typeof n.props.onPress === 'function',
  )[0]!;
  act(() => cancel.props.onPress());
  expect(closed).toBe(1);

  act(() => {
    tree.update(<PairwiseModal visible={false} comparison={stuck()} onClose={() => (closed += 1)} />);
  });
  act(() => {
    tree.update(<PairwiseModal visible comparison={stuck()} onClose={() => (closed += 1)} />);
  });
  act(() => {
    jest.advanceTimersByTime(LOADER_TIMEOUT_MS + 10);
  });
  expect(closed).toBe(2);
});

it('shows the place among hikes as hard, opens that list, and still saves', () => {
  const before = useTrailCache.getState().trails;
  const some = before.slice(0, 5);
  const [challenger, a, b, easy] = some;
  const sized = before.map((t) => (some.includes(t) ? { ...t, route_type: 'loop' as const, distance_km: t.id === easy!.id ? 2 : 7.242, elevation_gain_m: t.id === easy!.id ? 10 : 152.4 } : t));
  act(() => {
    useTrailCache.setState({ trails: sized });
    // A ranking whose trail isn't on the phone sits on top, and an easy one in between.
    useRankingStore.getState().setRankings([ranking('orphan', 'a0'), ranking(a!.id, 'a1'), ranking(easy!.id, 'a2'), ranking(b!.id, 'a3')]);
  });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<Harness />);
  });
  act(() => comparison.start(challenger!.id));
  act(() => comparison.pickBucket('loved'));
  // Below everything except the last.
  while (comparison.phase === 'compare') act(() => comparison.choose(comparison.round!.opponent.id === b!.id ? 'challenger' : 'opponent'));
  expect(comparison.preview?.ordinalRank).toBe(3);
  const line = '#2 of 3 moderate hikes';
  expect(texts(tree)).toContain(line);
  const names = () => texts(tree).filter((t) => [a!.name, b!.name, challenger!.name].includes(t));
  const shown = names().length;
  act(() => tree.root.findAll((n) => n.props.accessibilityLabel === line && n.props.onPress)[0]!.props.onPress());
  expect(names().slice(shown)).toEqual([a!.name, challenger!.name, b!.name]);
  act(() => tree.root.findAll((n) => n.props.accessibilityLabel === 'Done' && n.props.onPress)[0]!.props.onPress());
  expect(useRankingStore.getState().rankings.some((r) => r.trail_id === challenger!.id)).toBe(true);
  act(() => useTrailCache.setState({ trails: before }));
});
