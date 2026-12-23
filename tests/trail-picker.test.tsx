import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { TextInput } from 'react-native';

import { NAME_LATER, TrailPicker } from '@/components/log/TrailPicker';
import { useTrailCache } from '@/stores/trailCache';

jest.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));
const mockEnsure = jest.fn();
jest.mock('@/lib/catalogRemote', () => ({ ensureTrail: (id: string) => mockEnsure(id) }));
let mockHits: { id: string; name: string; region: string }[] = [];
jest.mock('@/hooks/useCatalogSearch', () => ({ useCatalogSearch: () => ({ hits: mockHits, loading: false }) }));

const labels = (tree: ReactTestRenderer) =>
  [...new Set(tree.root.findAll((n) => n.props.accessibilityRole === 'radio').map((n) => n.props.accessibilityLabel as string))];
const tap = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === label)[0]!.props.onPress();

function open() {
  const onSelect = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<TrailPicker selectedId={NAME_LATER} onSelect={onSelect} />); });
  return { tree, onSelect };
}
const type = (tree: ReactTestRenderer, text: string) => act(() => tree.root.findByType(TextInput).props.onChangeText(text));

beforeEach(() => {
  mockHits = [];
  mockEnsure.mockReset();
  useTrailCache.setState({ logs: [] });
});

it('keeps naming it later as the first choice', () => {
  const { tree } = open();
  expect(labels(tree)[0]).toBe('Name it at the end');
  act(() => tree.unmount());
});

it('finds a trail on the phone and picks it', () => {
  const trail = useTrailCache.getState().trails[0]!;
  const { tree, onSelect } = open();
  type(tree, trail.name);
  expect(labels(tree)).toContain(trail.name);
  act(() => tap(tree, trail.name));
  expect(onSelect).toHaveBeenCalledWith(trail.id);
  act(() => tree.unmount());
});

it('loads a server result before picking it', async () => {
  mockHits = [{ id: 'far', name: 'Faraway Ridge', region: 'Nowhere, AK' }];
  mockEnsure.mockResolvedValue({ id: 'far' });
  const { tree, onSelect } = open();
  type(tree, 'faraway');
  await act(async () => { tap(tree, 'Faraway Ridge'); });
  expect(mockEnsure).toHaveBeenCalledWith('far');
  expect(onSelect).toHaveBeenCalledWith('far');
  act(() => tree.unmount());
});

it('says so when a result will not open, and picks nothing', async () => {
  mockHits = [{ id: 'far', name: 'Faraway Ridge', region: 'Nowhere, AK' }];
  mockEnsure.mockRejectedValue(new Error('offline'));
  const { tree, onSelect } = open();
  type(tree, 'faraway');
  await act(async () => { tap(tree, 'Faraway Ridge'); });
  expect(onSelect).not.toHaveBeenCalled();
  expect(JSON.stringify(tree.toJSON())).toContain('name it at the end');
  act(() => tree.unmount());
});

it('says while a trail is opening, and a later choice wins over it', async () => {
  mockHits = [{ id: 'far', name: 'Faraway Ridge', region: 'Nowhere, AK' }];
  let arrive!: (trail: object) => void;
  mockEnsure.mockReturnValue(new Promise((resolve) => { arrive = resolve; }));
  const onSelect = jest.fn();
  const onOpening = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<TrailPicker selectedId={NAME_LATER} onSelect={onSelect} onOpening={onOpening} />); });
  type(tree, 'faraway');
  act(() => tap(tree, 'Faraway Ridge'));
  expect(onOpening).toHaveBeenLastCalledWith(true);
  type(tree, '');
  act(() => tap(tree, labels(tree)[0]!));
  expect(onOpening).toHaveBeenLastCalledWith(false);
  await act(async () => arrive({ id: 'far' }));
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(onSelect).toHaveBeenCalledWith(NAME_LATER);
  act(() => tree.unmount());
});

it('picks nothing once the picker is closed', async () => {
  mockHits = [{ id: 'far', name: 'Faraway Ridge', region: 'Nowhere, AK' }];
  let arrive!: (trail: object) => void;
  mockEnsure.mockReturnValue(new Promise((resolve) => { arrive = resolve; }));
  const { tree, onSelect } = open();
  type(tree, 'faraway');
  act(() => tap(tree, 'Faraway Ridge'));
  act(() => tree.unmount());
  await act(async () => arrive({ id: 'far' }));
  expect(onSelect).not.toHaveBeenCalled();
});
