import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LeaderboardReveal } from '@/components/ranking/LeaderboardReveal';
import { clearRankArrival } from '@/components/ranking/rankArrival';
import { formatRankScore } from '@/lib/ranking';
import { useTrailCache } from '@/stores/trailCache';
import type { LeaderboardEntry, TrailRanking } from '@/types/trail';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success' },
}));

function entry(index: number, isNew = false): LeaderboardEntry {
  const trail = useTrailCache.getState().trails[index]!;
  const ranking = {
    id: `r-${trail.id}`,
    user_id: 'me',
    trail_id: trail.id,
    hike_type: 'hike',
    bucket: 'loved',
    position: `a${index}`,
    score: 9.5 - index,
    comparison_count: 1,
    updated_at: '',
  } as TrailRanking;
  return { trail, ranking, score: ranking.score, ordinal: index + 1, isNew };
}

function renderReveal(onBack: () => void, onDone: () => void): ReactTestRenderer {
  const entries = [entry(0), entry(1, true), entry(2)];
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <LeaderboardReveal
          entries={entries}
          ordinalRank={2}
          score={8.5}
          count={3}
          bucket="loved"
          trailName={entries[1]!.trail.name}
          onBack={onBack}
          onDone={onDone}
          difficulty={null}
          onDifficulty={() => {}}
        />
      </SafeAreaProvider>,
    );
  });
  return tree;
}

afterEach(() => {
  clearRankArrival();
});

it('shows the final score and keeps Done and Undo tappable under Reduce Motion', () => {
  const onBack = jest.fn();
  const onDone = jest.fn();
  const tree = renderReveal(onBack, onDone);

  expect(tree.root.findByProps({ accessibilityLabel: formatRankScore(8.5) })).toBeTruthy();
  const names = tree.root.findAllByType(Text).map((node) => String(node.props.children));
  expect(names).toEqual(expect.arrayContaining(['Undo last pick', 'Done', useTrailCache.getState().trails[1]!.name]));

  const row = tree.root.findAllByType(View).find((node) => {
    const style = Object.assign({}, ...[node.props.style].flat(4).filter((item) => item && typeof item === 'object'));
    return style.flexDirection === 'row' && style.gap === 12 && style.paddingHorizontal === 14;
  });
  expect(row).toBeTruthy();

  act(() => {
    tree.root.findByProps({ accessibilityLabel: 'Done' }).props.onPress();
  });
  expect(onDone).toHaveBeenCalledTimes(1);

  const undoLabel = tree.root.findAllByType(Text).find((node) => node.props.children === 'Undo last pick');
  let pressable: ReactTestRenderer['root'] | null = undoLabel?.parent ?? null;
  while (pressable && !pressable.props.onPress) pressable = pressable.parent;
  act(() => {
    pressable?.props.onPress();
  });
  expect(onBack).toHaveBeenCalledTimes(1);
  act(() => {
    tree.unmount();
  });
});
