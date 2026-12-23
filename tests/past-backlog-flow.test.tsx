import { act, create } from 'react-test-renderer';

import { PastBacklogSheet } from '@/components/log/PastBacklogSheet';
import { usePastBacklog, type PastBacklogModel } from '@/hooks/usePastBacklog';
import { useTrailComparison, type UseTrailComparisonResult } from '@/hooks/useTrailComparison';
import { buildPastHikeLog } from '@/lib/pastHike';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';

jest.mock('expo-router', () => ({ useFocusEffect: jest.fn(), useRouter: () => ({ push: jest.fn() }) }));

jest.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));
jest.mock('@/lib/remoteSync', () => ({
  pushRankings: jest.fn(async () => undefined),
  pushComparison: jest.fn(async () => undefined),
  pushPost: jest.fn(async () => undefined),
  pushLog: jest.fn(async () => undefined),
  pushTrail: jest.fn(async () => undefined),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/components/log/TrailNameField', () => ({ TrailNameField: () => null }));
jest.mock('@/components/log/PastHikeSuggestions', () => ({ PastHikeSuggestions: () => null }));
jest.mock('@/components/log/HikeDateField', () => ({ HikeDateField: () => null }));

let comparison!: UseTrailComparisonResult;
let backlog!: PastBacklogModel;

function RankHarness() {
  comparison = useTrailComparison();
  return null;
}

function BacklogHarness() {
  backlog = usePastBacklog();
  return null;
}

const mounted: { unmount: () => void }[] = [];

beforeEach(() => {
  useRankingStore.setState({ rankings: [], comparisons: [] });
});

afterEach(() => {
  act(() => {
    mounted.forEach((tree) => tree.unmount());
  });
  mounted.length = 0;
});

it('starts in the bucket when none is chosen, and skips it when a past hike already has one', () => {
  const [first, second] = useTrailCache.getState().trails;
  act(() => {
    mounted.push(create(<RankHarness />));
  });
  act(() => comparison.start(first!.id));
  expect(comparison.phase).toBe('bucket');

  act(() => comparison.start(first!.id, 'log-1', 'loved'));
  expect(comparison.phase).toBe('preview');
  expect(comparison.preview?.count).toBe(1);
  expect(comparison.preview?.ordinalRank).toBe(1);

  act(() => {
    comparison.place();
    comparison.reset();
    comparison.start(second!.id, 'log-2', 'loved');
  });
  expect(comparison.phase).toBe('compare');
  expect(comparison.trailId).toBe(second!.id);
  expect(comparison.round?.opponent.id).toBe(first!.id);
  expect(comparison.progress?.remaining).toBe(1);
});

it('saves an undated past hike off the feed and refuses a second copy', () => {
  const trail = useTrailCache.getState().trails[0]!;
  act(() => {
    mounted.push(create(<BacklogHarness />));
  });
  act(() => backlog.onAddTrail(trail.id));
  act(() => backlog.onAddTrail(trail.id));
  expect(backlog.items).toHaveLength(1);
  expect(backlog.notice).toMatch(/already in this batch/);

  act(() => backlog.onBucket(backlog.items[0]!.key, 'fine'));
  const pushed: string[] = [];
  let savedUndated = false;
  let result!: ReturnType<PastBacklogModel['commit']>;
  act(() => {
    result = backlog.commit({
      logPast: (draft) => {
        const log = buildPastHikeLog(draft);
        savedUndated = log?.date_unknown === true;
        return log;
      },
      addTrail: () => undefined,
      pushTrail: () => undefined,
      pushLog: (log) => {
        pushed.push(log.id);
      },
    });
  });
  expect(result.refused).toBe(false);
  expect(result.steps).toHaveLength(1);
  expect(result.steps[0]?.bucket).toBe('fine');
  // Undated, so it never posts (pushPost skips date_unknown) and is left out of the batch.
  expect(savedUndated).toBe(true);
  expect(result.logIds).toHaveLength(1);
  expect(pushed).toHaveLength(1);
  expect(backlog.items).toHaveLength(0);
  let again!: ReturnType<PastBacklogModel['commit']>;
  act(() => {
    again = backlog.commit({
      logPast: () => {
        throw new Error('second save');
      },
      addTrail: () => undefined,
      pushTrail: () => undefined,
      pushLog: () => undefined,
    });
  });
  expect(again.saved).toBe(0);
  expect(again.steps).toHaveLength(0);
});

it('keeps an already ranked trail out of the ranking steps', () => {
  const trail = useTrailCache.getState().trails[0]!;
  useRankingStore.setState({
    rankings: [
      {
        id: 'r1',
        user_id: 'me',
        trail_id: trail.id,
        hike_type: 'hike',
        bucket: 'loved',
        position: 'a0',
        comparison_count: 1,
        score: 8.5,
        updated_at: '',
        difficulty: null,
      },
    ],
    comparisons: [],
  });
  act(() => {
    mounted.push(create(<BacklogHarness />));
  });
  act(() => backlog.onAddTrail(trail.id));
  expect(backlog.items[0]?.keepRank).toBe(true);
  expect(backlog.summary.canCommit).toBe(true);
  expect(backlog.summary.toRank).toBe(0);
  let result!: ReturnType<PastBacklogModel['commit']>;
  act(() => {
    result = backlog.commit({
      logPast: (draft) => buildPastHikeLog(draft),
      addTrail: () => undefined,
      pushTrail: () => undefined,
      pushLog: () => undefined,
    });
  });
  expect(result.steps).toHaveLength(0);
  expect(result.saved).toBe(1);
});

it('shows an empty batch, a rating gate, and undo', () => {
  const trail = useTrailCache.getState().trails[1]!;
  let model!: PastBacklogModel;
  const commit = jest.fn();
  function SheetHarness() {
    model = usePastBacklog();
    return <PastBacklogSheet visible trails={useTrailCache.getState().trails} model={model} onClose={jest.fn()} onCommit={commit} onDetailed={jest.fn()} />;
  }
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<SheetHarness />);
    mounted.push(tree);
  });
  const labels = () => tree.root.findAll((node) => typeof node.props.accessibilityLabel === 'string').map((node) => node.props.accessibilityLabel as string);
  expect(labels()).toContain('Add a hike');
  // Photos, notes and the place are on each row; there's no second form to send people to.
  expect(labels()).not.toContain('One hike, with photos');
  expect(tree.root.findByProps({ accessibilityLabel: 'Add a hike' }).props.accessibilityState).toEqual({ disabled: true });

  act(() => model.onAddTrail(trail.id));
  expect(labels()).toContain('Rate each hike');
  // Still a gate: pressing points at the unrated hike instead of saving.
  act(() => {
    tree.root.findByProps({ accessibilityLabel: 'Rate each hike' }).props.onPress();
  });
  expect(model.items).toHaveLength(1);
  expect(labels()).toContain(`${trail.name} needs a rating`);
  expect(commit).not.toHaveBeenCalled();

  act(() => model.onBucket(model.items[0]!.key, 'loved'));
  expect(labels()).toContain('Rank hike');
  expect(tree.root.findByProps({ accessibilityLabel: 'Rank hike' }).props.accessibilityState.disabled).toBe(false);

  act(() => {
    tree.root.findByProps({ accessibilityLabel: `Remove ${trail.name}` }).props.onPress();
  });
  expect(model.items).toHaveLength(0);
  expect(labels().some((label) => label.startsWith('Undo remove'))).toBe(true);

  act(() => {
    tree.root.findByProps({ accessibilityLabel: `Undo remove ${trail.name}` }).props.onPress();
  });
  expect(model.items.map((item) => item.trailId)).toEqual([trail.id]);
});

it('never leaves the button dead: with one past hike ranked, the next hike can be flagged, rated and ranked', () => {
  const [first, second] = useTrailCache.getState().trails;
  // The first past hike is already ranked.
  useRankingStore.setState({
    rankings: [
      {
        id: 'r1',
        user_id: 'me',
        trail_id: first!.id,
        hike_type: 'hike',
        bucket: 'loved',
        position: 'a0',
        comparison_count: 0,
        score: 10,
        updated_at: '',
        difficulty: null,
      },
    ],
    comparisons: [],
  });
  let model!: PastBacklogModel;
  let ranking!: UseTrailComparisonResult;
  const onCommit = jest.fn(() => {
    // What the Log screen does: save the batch, then start ranking its first step.
    const result = model.commit({
      logPast: (draft) => buildPastHikeLog(draft),
      addTrail: () => undefined,
      pushTrail: () => undefined,
      pushLog: () => undefined,
    });
    const step = result.steps[0];
    if (step) ranking.start(step.trailId, step.logId, step.bucket);
  });
  function SheetHarness() {
    model = usePastBacklog();
    ranking = useTrailComparison();
    return <PastBacklogSheet visible trails={useTrailCache.getState().trails} model={model} onClose={jest.fn()} onCommit={onCommit} onDetailed={jest.fn()} />;
  }
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(<SheetHarness />);
    mounted.push(tree);
  });

  act(() => model.onAddTrail(second!.id));
  const rate = tree.root.findByProps({ accessibilityLabel: 'Rate each hike' });
  // Not a dead button: on a phone the rating chips can sit under the keyboard or the date picker.
  expect(rate.props.accessibilityState.disabled).toBe(false);
  act(() => {
    rate.props.onPress();
  });
  expect(onCommit).not.toHaveBeenCalled();
  expect(tree.root.findAll((node) => node.props.accessibilityLabel === `${second!.name} needs a rating`).length).toBeGreaterThan(0);

  act(() => model.onBucket(model.items[0]!.key, 'loved'));
  expect(tree.root.findAll((node) => node.props.accessibilityLabel === `${second!.name} needs a rating`)).toHaveLength(0);
  const rank = tree.root.findByProps({ accessibilityLabel: 'Rank hike' });
  expect(rank.props.accessibilityState.disabled).toBe(false);
  act(() => {
    rank.props.onPress();
  });
  expect(onCommit).toHaveBeenCalledTimes(1);
  expect(ranking.phase).toBe('compare');
  expect(ranking.trailId).toBe(second!.id);
  expect(ranking.round?.opponent.id).toBe(first!.id);
});

it('gives a new trail the place typed on its row, and each typed name its own trail', () => {
  act(() => {
    mounted.push(create(<BacklogHarness />));
  });
  act(() => backlog.onCreate('Crystal Lake'));
  act(() => backlog.onCreate('Edge of the World'));
  expect(backlog.items).toHaveLength(2);
  act(() => backlog.onPatch(backlog.items[0]!.key, { place: 'Ketchikan, AK' }));
  act(() => backlog.onBucket(backlog.items[0]!.key, 'loved'));
  act(() => backlog.onBucket(backlog.items[1]!.key, 'fine'));
  const added: { id: string; name: string; region: string }[] = [];
  const logged: { trailId: string }[] = [];
  act(() => {
    backlog.commit({
      logPast: (draft) => {
        logged.push({ trailId: draft.trailId });
        return buildPastHikeLog(draft);
      },
      addTrail: (trail) => {
        added.push({ id: trail.id, name: trail.name, region: trail.region });
      },
      pushTrail: () => undefined,
      pushLog: () => undefined,
    });
  });
  expect(added.map((t) => t.name)).toEqual(['Crystal Lake', 'Edge of the World']);
  expect(added[0]!.region).toBe('Ketchikan, AK');
  // Two names, two trails, and each hike on its own.
  expect(new Set(added.map((t) => t.id)).size).toBe(2);
  expect(logged.map((l) => l.trailId)).toEqual(added.map((t) => t.id));
});
