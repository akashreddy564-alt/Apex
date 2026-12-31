import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';

import { HikeJournal } from '@/components/log/HikeJournal';
import { JournalPreview } from '@/components/log/JournalPreview';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';
import type { HikeLog } from '@/types/trail';

const trails = useTrailCache.getState().trails.slice(0, 12);

function hike(id: string, trailId: string, created_at: string, more: Partial<HikeLog> = {}): HikeLog {
  return { id, user_id: 'me', trail_id: trailId, duration_seconds: 0, photos: [], notes: '', recorded_path: null, created_at, ...more } as HikeLog;
}

function show(logs: HikeLog[], handlers: Partial<{ onOpen: jest.Mock; onDelete: jest.Mock; onRank: jest.Mock }> = {}): ReactTestRenderer {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<HikeJournal logs={logs} trails={trails} onOpen={jest.fn()} onDelete={jest.fn()} onRank={jest.fn()} {...handlers} />);
  });
  return tree;
}
const words = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((n) => String([n.props.children].flat().join('')));
const button = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!;
const patches = (tree: ReactTestRenderer) => tree.root.findAll((n) => n.props.testID === 'trail-patch' && typeof n.type === 'string');

beforeEach(() => act(() => useRankingStore.getState().setRankings([])));

it('groups hikes by year with a patch on each, and never dates a hike whose day isn’t known', () => {
  const tree = show([
    hike('old', trails[0]!.id, '2025-05-18T12:00:00Z', { date_unknown: true }),
    hike('new', trails[1]!.id, '2026-10-17T12:00:00Z', { notes: 'Windy at the top', distance_km: 10, elevation_gain_m: 100, duration_seconds: 3600 }),
  ]);
  const shown = words(tree);
  expect(shown).toEqual(expect.arrayContaining(['2026', 'Date not known', 'OCT', '17', 'Windy at the top', '6.2', '328']));
  expect(shown).not.toContain('2025');
  expect(shown).not.toContain('MAY');
  expect(patches(tree)).toHaveLength(2);
});

it('leaves out miles and climb until a hike has logged some', () => {
  const shown = words(show([hike('a', trails[0]!.id, '2026-10-17T12:00:00Z')]));
  expect(shown).toContain('hike');
  expect(shown).not.toContain('miles');
  expect(shown).not.toContain('ft climbed');
});

it('opens a hike on tap, ranks an unranked one and deletes on swipe', () => {
  const handlers = { onOpen: jest.fn(), onDelete: jest.fn(), onRank: jest.fn() };
  const log = hike('a', trails[0]!.id, '2026-10-17T12:00:00Z');
  const tree = show([log], handlers);
  act(() => button(tree, `${trails[0]!.name} details`).props.onPress());
  expect(handlers.onOpen).toHaveBeenCalledWith('a');
  act(() => button(tree, `Rank ${trails[0]!.name}`).props.onPress());
  expect(handlers.onRank).toHaveBeenCalledWith(log);
  const swipe = tree.root.findAll((n) => n.props.title === 'Delete this hike?')[0]!;
  act(() => swipe.props.onDelete());
  expect(handlers.onDelete).toHaveBeenCalledWith('a');
});

it('lists a long log a few hikes at a time', () => {
  const tree = show(trails.slice(0, 11).map((t, i) => hike(`h${i}`, t.id, `2026-10-${10 + i}T12:00:00Z`)));
  expect(patches(tree)).toHaveLength(8);
  expect(words(tree)).toContain('11 hikes');
  const more = tree.root.findAllByType(Text).find((n) => n.props.children === 'Show 3 more')!;
  let target = more.parent;
  while (target && !target.props.onPress) target = target.parent;
  act(() => target!.props.onPress());
  expect(patches(tree)).toHaveLength(11);
});

it('invites a first hike when the log is empty', () => {
  expect(words(show([])).some((t) => t.includes('Your first hike goes here'))).toBe(true);
});

it('previews the newest hikes on Rankings, each opening its details, with a way to the journal', () => {
  const onOpen = jest.fn();
  const onSeeAll = jest.fn();
  const logs = trails.slice(0, 7).map((t, i) => hike(`h${i}`, t.id, `2026-10-${10 + i}T12:00:00Z`));
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<JournalPreview logs={logs} trails={trails} onOpen={onOpen} onSeeAll={onSeeAll} />);
  });
  expect(patches(tree)).toHaveLength(5);
  expect(words(tree)).toContain('See all 7');
  act(() => button(tree, `${trails[6]!.name}, Oct 16, 2026, details`).props.onPress());
  expect(onOpen).toHaveBeenCalledWith('h6');
  act(() => button(tree, 'See all your hikes').props.onPress());
  expect(onSeeAll).toHaveBeenCalled();
});

it('has no preview before the first hike', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<JournalPreview logs={[]} trails={trails} onOpen={jest.fn()} onSeeAll={jest.fn()} />);
  });
  expect(tree.toJSON()).toBeNull();
});
