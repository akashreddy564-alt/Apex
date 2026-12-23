import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { Switch, Text, TextInput } from 'react-native';

import { PairwiseModal } from '@/components/ranking/PairwiseModal';
import { useTrailComparison, type UseTrailComparisonResult } from '@/hooks/useTrailComparison';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';

jest.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));
jest.mock('@/lib/reviewPrompt', () => ({ maybeAskForReview: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file:///a.jpg' }, { uri: 'file:///b.jpg' }] })),
}));
const mockUploads: ((stored: string) => void)[] = [];
jest.mock('@/lib/hikePhotos', () => ({
  persistHikePhoto: () => new Promise((resolve) => mockUploads.push(resolve)),
  isStoragePhotoRef: () => false,
  resolvePhotoUri: async (stored: string) => stored,
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }), useFocusEffect: () => undefined }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const client = new QueryClient();
let comparison!: UseTrailComparisonResult;
const onClose = jest.fn();
const onRanked = jest.fn();
const onUnhide = jest.fn();

function Harness({ visible, details }: { visible: boolean; details: boolean }) {
  comparison = useTrailComparison();
  return (
    <QueryClientProvider client={client}>
      <PairwiseModal visible={visible} comparison={comparison} onClose={onClose} onRanked={onRanked} onUnhide={onUnhide} logId="log-1" details={details} />
    </QueryClientProvider>
  );
}

const words = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((n) => [n.props.children].flat(3).join('')).join(' | ');
const button = (tree: ReactTestRenderer, label: string | RegExp): ReactTestInstance =>
  tree.root.findAll((n) => typeof n.props.onPress === 'function' && (typeof label === 'string' ? n.props.accessibilityLabel === label : label.test(n.props.accessibilityLabel ?? '')))[0]!;
const log = () => useTrailCache.getState().logs.find((l) => l.id === 'log-1')!;

function open(details = true) {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<Harness visible={false} details={details} />); });
  act(() => comparison.start(log().trail_id, 'log-1'));
  act(() => tree.update(<Harness visible details={details} />));
  return tree;
}

beforeEach(() => {
  jest.useFakeTimers();
  onClose.mockClear();
  onRanked.mockClear();
  onUnhide.mockClear();
  mockUploads.length = 0;
  const trail = useTrailCache.getState().trails[0]!;
  useRankingStore.getState().setRankings([]);
  useTrailCache.setState({
    logs: [{ id: 'log-1', user_id: 'me', trail_id: trail.id, duration_seconds: 600, photos: [], notes: null, recorded_path: null, created_at: '2026-12-21T22:00:00.000Z' }],
  });
});
afterEach(() => jest.useRealTimers());

it('asks for details, then ranks, then shares', () => {
  const tree = open();
  expect(words(tree)).toContain('Next: rank it');
  act(() => tree.root.findByType(TextInput).props.onChangeText('Icy near the top'));
  act(() => button(tree, 'Next, rank this hike').props.onPress());
  expect(log().notes).toBe('Icy near the top');
  expect(words(tree)).toMatch(/How was/);

  act(() => button(tree, /loved/i).props.onPress());
  act(() => { jest.advanceTimersByTime(2000); });
  expect(words(tree)).toContain('Next: share it');
  act(() => button(tree, /share it/i).props.onPress());

  // Posted before the poster shows, and the sheet is still open on it.
  expect(onRanked).toHaveBeenCalledTimes(1);
  expect(onClose).not.toHaveBeenCalled();
  expect(words(tree)).toContain('Share your hike');
  expect(useRankingStore.getState().rankings).toHaveLength(1);
  act(() => button(tree, 'Done').props.onPress());
  expect(onClose).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});

it('keeps what you typed when you close on the details step', () => {
  const tree = open();
  act(() => tree.root.findByType(TextInput).props.onChangeText('Muddy'));
  act(() => button(tree, 'Close').props.onPress());
  expect(log().notes).toBe('Muddy');
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(useRankingStore.getState().rankings).toHaveLength(0);
  act(() => tree.unmount());
});

it('goes straight to the rating when the details were already given', () => {
  const tree = open(false);
  expect(words(tree)).toMatch(/How was/);
  act(() => tree.unmount());
});

it('keeps photos that finish uploading after you moved on to ranking', async () => {
  const tree = open();
  await act(async () => button(tree, 'Add photos').props.onPress());
  act(() => button(tree, 'Next, rank this hike').props.onPress());
  expect(words(tree)).toMatch(/How was/);
  await act(async () => mockUploads.shift()!('one.jpg'));
  await act(async () => mockUploads.shift()!('two.jpg'));
  expect(log().photos).toEqual(['one.jpg', 'two.jpg']);
  act(() => tree.unmount());
});

it('keeps photos when you go back to Details while they upload, then on again', async () => {
  const tree = open();
  await act(async () => button(tree, 'Add photos').props.onPress());
  act(() => button(tree, 'Next, rank this hike').props.onPress());
  act(() => button(tree, 'Back').props.onPress());
  await act(async () => mockUploads.shift()!('one.jpg'));
  await act(async () => mockUploads.shift()!('two.jpg'));
  act(() => button(tree, 'Next, rank this hike').props.onPress());
  expect(log().photos).toEqual(['one.jpg', 'two.jpg']);
  act(() => tree.unmount());
});

it('an upload that lands after a photo was taken out does not bring it back', async () => {
  useTrailCache.getState().updateLog('log-1', { photos: ['old.jpg'] });
  const tree = open();
  await act(async () => button(tree, 'Add photo').props.onPress());
  act(() => button(tree, 'Next, rank this hike').props.onPress());
  act(() => button(tree, 'Back').props.onPress());
  act(() => button(tree, 'Remove photo').props.onPress());
  await act(async () => mockUploads.shift()!('one.jpg'));
  expect(log().photos).toEqual(['one.jpg']);
  act(() => tree.unmount());
});

const ranked = (difficulty: number | null) =>
  useRankingStore.setState({
    rankings: [{ id: 'r1', user_id: 'me', trail_id: log().trail_id, hike_type: 'hike', bucket: 'loved', position: 'a0', comparison_count: 1, score: 9, updated_at: '', difficulty }],
    comparisons: [],
  });
const savedDifficulty = () => useRankingStore.getState().rankings.find((r) => r.trail_id === log().trail_id)?.difficulty;

it('keeps how hard it was when Details is closed', () => {
  ranked(null);
  const tree = open();
  act(() => button(tree, 'Strenuous').props.onPress());
  act(() => button(tree, 'Close').props.onPress());
  expect(savedDifficulty()).toBe(4);
  act(() => tree.unmount());
});

it('keeps how hard it was on a hike with no ranking yet, for when it is ranked', () => {
  let tree = open();
  act(() => button(tree, 'Strenuous').props.onPress());
  act(() => button(tree, 'Close').props.onPress());
  expect(log().difficulty).toBe('4');
  act(() => tree.unmount());

  tree = open();
  act(() => button(tree, 'Next, rank this hike').props.onPress());
  act(() => button(tree, /loved/i).props.onPress());
  act(() => { jest.advanceTimersByTime(2000); });
  act(() => button(tree, /share it/i).props.onPress());
  expect(savedDifficulty()).toBe(4);
  act(() => tree.unmount());
});

it('clears how hard it was when you clear it, and leaves it alone when you do not touch it', () => {
  ranked(4);
  let tree = open();
  act(() => button(tree, 'Close').props.onPress());
  expect(savedDifficulty()).toBe(4);
  act(() => tree.unmount());

  tree = open();
  act(() => button(tree, 'Strenuous').props.onPress());
  act(() => button(tree, 'Next, rank this hike').props.onPress());
  act(() => button(tree, 'Rank it again').props.onPress());
  act(() => button(tree, /loved/i).props.onPress());
  act(() => { jest.advanceTimersByTime(2000); });
  act(() => button(tree, /share it/i).props.onPress());
  expect(savedDifficulty()).toBeNull();
  act(() => tree.unmount());
});

it('says when a hidden hike is shown again, so it can post', () => {
  useTrailCache.getState().updateLog('log-1', { hidden: true });
  const tree = open();
  act(() => tree.root.findByType(Switch).props.onValueChange(false));
  act(() => button(tree, 'Next, rank this hike').props.onPress());
  expect(log().hidden).toBe(false);
  expect(onUnhide).toHaveBeenCalledWith('log-1');
  act(() => tree.unmount());
});

it('says nothing when the switch was not touched', () => {
  const tree = open();
  act(() => button(tree, 'Next, rank this hike').props.onPress());
  expect(onUnhide).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

describe('a trail hiked again', () => {
  // Second of three, all loved.
  const three = () => {
    const [first, second] = useTrailCache.getState().trails.filter((t) => t.id !== log().trail_id);
    const row = (id: string, trail_id: string, position: string) => ({ id, user_id: 'me', trail_id, hike_type: 'hike', bucket: 'loved' as const, position, comparison_count: 1, score: 0, updated_at: '', difficulty: null });
    useRankingStore.getState().setRankings([row('r0', first!.id, 'a0'), row('r1', log().trail_id, 'a1'), row('r2', second!.id, 'a2')]);
  };

  it('keeps its place in one tap, posts, and goes on to share', () => {
    three();
    const before = useRankingStore.getState().rankings;
    const tree = open();
    act(() => button(tree, 'Next, rank this hike').props.onPress());
    expect(words(tree)).toMatch(/at #2 of 3/);
    expect(words(tree)).not.toMatch(/How was/);
    act(() => button(tree, 'Keep it at #2').props.onPress());
    expect(useRankingStore.getState().rankings).toEqual(before);
    expect(onRanked).toHaveBeenCalledTimes(1);
    expect(words(tree)).toContain('Share your hike');
    act(() => button(tree, 'Done').props.onPress());
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('saves a new difficulty when the place is kept', () => {
    three();
    const tree = open();
    act(() => button(tree, 'Strenuous').props.onPress());
    act(() => button(tree, 'Next, rank this hike').props.onPress());
    act(() => button(tree, 'Keep it at #2').props.onPress());
    expect(savedDifficulty()).toBe(4);
    act(() => tree.unmount());
  });

  it('ranks it again into one row, and Back returns to the old place', () => {
    three();
    const tree = open(false);
    act(() => button(tree, 'Rank it again').props.onPress());
    expect(words(tree)).toMatch(/How was/);
    act(() => button(tree, 'Back').props.onPress());
    expect(words(tree)).toMatch(/at #2 of 3/);
    act(() => button(tree, 'Rank it again').props.onPress());
    act(() => comparison.pickBucket('fine'));
    act(() => button(tree, /share it/i).props.onPress());
    const { rankings } = useRankingStore.getState();
    expect(rankings).toHaveLength(3);
    expect(rankings.find((r) => r.trail_id === log().trail_id)?.bucket).toBe('fine');
    act(() => tree.unmount());
  });

  it('closing leaves the old place alone', () => {
    three();
    const before = useRankingStore.getState().rankings;
    const tree = open(false);
    act(() => button(tree, 'Close').props.onPress());
    expect(useRankingStore.getState().rankings).toEqual(before);
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });
});
