import { act, create, type ReactTestRenderer } from 'react-test-renderer';

process.env.EXPO_PUBLIC_MAPBOX_TOKEN = 'pk.test';
const mockView = jest.fn((_: Record<string, unknown>) => null);
jest.mock('@/components/flyover/FlyoverView', () => ({ FlyoverView: (props: Record<string, unknown>) => mockView(props) }));

/* eslint-disable import/first */
import type { ResultsMap as Map } from '@/components/search/ResultsMap';
/* eslint-enable import/first */
const { ResultsMap } = require('@/components/search/ResultsMap') as { ResultsMap: typeof Map };
const { MapPreload } = require('@/components/search/MapPreload') as typeof import('@/components/search/MapPreload');

const view = () => mockView.mock.calls.at(-1)![0] as { html: string; send: { message: string } | null; onMessage: (data: string) => void };
const say = (msg: string) => act(async () => view().onMessage(msg));
let tree: ReactTestRenderer;
beforeEach(() => mockView.mockClear());
afterEach(() => act(() => tree.unmount()));

it('sends the hiker’s position as soon as the page can take it, then pins, without a reload', async () => {
  const at = { point: [-84.4, 33.7] as [number, number], you: true };
  await act(async () => void (tree = create(<ResultsMap trails={[]} center={null} onOpen={() => {}} />)));
  const { html } = view();
  await say('{"type":"boot"}');
  expect(view().send).toBeNull();
  await act(async () => tree.update(<ResultsMap trails={[]} center={at} onOpen={() => {}} />));
  expect(JSON.parse(view().send!.message)).toMatchObject({ pins: [], center: at });
  const trail = { id: 't', name: 'T', region: 'GA', tag: null, wellKnown: true, point: at.point, awayM: 1 };
  await act(async () => tree.update(<ResultsMap trails={[trail]} center={at} onOpen={() => {}} />));
  expect(JSON.parse(view().send!.message).pins).toHaveLength(1);
  expect(view().html).toBe(html);
  expect(JSON.stringify(tree.toJSON())).toContain('Loading map');
  await say('{"type":"ready"}');
  expect(JSON.stringify(tree.toJSON())).not.toContain('Loading map');
});

it('the preload waits for Home, goes away when it has the code, and runs once', async () => {
  jest.useFakeTimers();
  await act(async () => void (tree = create(<MapPreload />)));
  expect(mockView).not.toHaveBeenCalled();
  await act(async () => void jest.advanceTimersByTime(3000));
  expect(mockView).toHaveBeenCalled();
  await say('done');
  expect(tree.toJSON()).toBeNull();
  mockView.mockClear();
  await act(async () => void (tree = create(<MapPreload />)));
  await act(async () => void jest.advanceTimersByTime(5000));
  expect(mockView).not.toHaveBeenCalled();
  jest.useRealTimers();
});
