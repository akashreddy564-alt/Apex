import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { PastHikeSuggestions } from '@/components/log/PastHikeSuggestions';
import { APEX_PICKS } from '@/lib/homeNearby';
import type { BacklogItem } from '@/lib/pastBacklog';
import { useTrailCache } from '@/stores/trailCache';

jest.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));
jest.mock('expo-router', () => ({ useFocusEffect: () => undefined }));
jest.mock('@/hooks/useNearbyTrails', () => ({
  useNearbyTrails: () => ({ picks: jest.requireActual('@/lib/homeNearby').APEX_PICKS, anywhere: true }),
}));

const [first, second, third] = APEX_PICKS.cards.map((card) => card.trail);
const labels = (tree: ReactTestRenderer) => [
  ...new Set(tree.root.findAll((n) => n.props.accessibilityRole === 'button').map((n) => n.props.accessibilityLabel as string)),
];

it('adds a tapped trail, and leaves out ones already in the batch or the log', () => {
  useTrailCache.setState({ logs: [{ id: 'l', trail_id: second!.id } as never] });
  const onAdd = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<PastHikeSuggestions items={[{ trailId: first!.id } as BacklogItem]} onAdd={onAdd} />);
  });
  const shown = labels(tree).join('|');
  expect(shown).not.toContain(first!.name);
  expect(shown).not.toContain(second!.name);
  expect(shown).toContain(third!.name);
  const row = tree.root.findAll((n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel).includes(third!.name))[0]!;
  act(() => row.props.onPress());
  expect(onAdd).toHaveBeenCalledWith(third!.id);
  act(() => tree.unmount());
});

it('puts a trail this phone dropped back before adding it', () => {
  const { trails } = useTrailCache.getState();
  useTrailCache.setState({ logs: [], trails: trails.filter((t) => t.id !== first!.id) });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<PastHikeSuggestions items={[]} onAdd={(id) => expect(useTrailCache.getState().trails.some((t) => t.id === id)).toBe(true)} />);
  });
  const row = tree.root.findAll((n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel).includes(first!.name))[0]!;
  act(() => row.props.onPress());
  expect.assertions(1);
  act(() => tree.unmount());
});
