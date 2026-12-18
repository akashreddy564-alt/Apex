import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Celebration } from '@/components/trailwords/Celebration';
import { ResultsCard, type ResultsCardProps } from '@/components/trailwords/ResultsCard';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockCapture = jest.fn(async (..._args: unknown[]) => 'file:///switchback.png');
jest.mock('react-native-view-shot', () => ({ captureRef: (...args: unknown[]) => mockCapture(...args) }));
const mockShare = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: (...args: unknown[]) => mockShare(...args) }));

const card: ResultsCardProps = {
  day: '2026-12-12',
  seconds: 102,
  words: 8,
  average: 140,
  streak: 6,
  feed: { state: 'idle', onShare: jest.fn() },
};

function mount(element: React.ReactElement): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(element, { createNodeMock: () => ({}) });
  });
  return tree;
}
const words = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((node) => [node.props.children].flat(5).join('')).join('|');
const press = (tree: ReactTestRenderer, label: string) =>
  act(async () => {
    tree.root.findAll((node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0]!.props.onPress({});
  });

afterEach(() => {
  (globalThis as Record<string, unknown>).__APEX_REDUCE_MOTION__ = undefined;
  jest.clearAllMocks();
});

test('shows your time, the average and the streak', () => {
  const shown = words(mount(<ResultsCard {...card} />));
  expect(shown).toContain('1:42');
  expect(shown).toContain('38 seconds faster than today’s average');
  expect(shown).toContain('2:20');
  expect(shown).toContain('6 day streak');
});

test('leaves the average out until there is one, and streak and feed out of past grids', () => {
  const shown = words(mount(<ResultsCard {...card} average={null} streak={null} feed={null} />));
  expect(shown).toContain('All 8 words found');
  expect(shown).not.toContain('average');
  expect(shown).not.toContain('streak');
  expect(shown).not.toContain('Share to feed');
});

test('Share to feed posts, and Send shares a picture', async () => {
  const tree = mount(<ResultsCard {...card} />);
  await press(tree, 'Share to feed');
  expect(card.feed!.onShare).toHaveBeenCalledTimes(1);
  await press(tree, 'Send your time');
  expect(mockCapture).toHaveBeenCalledTimes(1);
  expect(mockShare).toHaveBeenCalledWith('file:///switchback.png', expect.anything());
});

test('confetti plays when solved, and not under Reduce Motion', () => {
  const props = { ...card, visible: true, onDone: jest.fn() };
  expect(mount(<Celebration {...props} />).root.findAllByProps({ testID: 'confetti' })).toHaveLength(0);
  (globalThis as Record<string, unknown>).__APEX_REDUCE_MOTION__ = false;
  const tree = mount(<Celebration {...props} />);
  expect(tree.root.findAllByProps({ testID: 'confetti' }).length).toBeGreaterThan(0);
  act(() => tree.unmount());
});
