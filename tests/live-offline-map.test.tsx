import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { GeoJSONLineString, Trail } from '@/types/trail';

const mockPages: { html: string; send: { message: string } | null; onMessage?: (data: string) => void }[] = [];
let mockMounts = 0;
jest.mock('@/components/flyover/FlyoverView', () => {
  const React = require('react');
  return {
    FlyoverView: (props: (typeof mockPages)[number]) => {
      React.useEffect(() => void mockMounts++, []);
      mockPages.push(props);
      return null;
    },
  };
});
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/offlineMapFiles', () => ({ canSaveMaps: true, hasMap: () => true, readTiles: jest.fn(), SaveStopped: class extends Error {} }));

import { LiveTopo } from '@/components/log/LiveTopo';
import { useOfflineMaps } from '@/stores/offlineMapsStore';

const path = (): GeoJSONLineString => ({ type: 'LineString', coordinates: [[-118, 36], [-118, 36.01], [-118, 36.02]] });
const point = (i: number) => ({ longitude: -118, latitude: 36 + i / 1000, accuracy: 5 });

it('while a hike records, the saved map is one page: a new point moves you, nothing reloads', () => {
  useOfflineMaps.setState({ maps: [{ trailId: 't', trail: {} as Trail, bytes: 1, savedAt: '' }] });
  let tree!: ReactTestRenderer;
  act(() => void (tree = create(<LiveTopo trailId="t" path={path()} points={[point(0)]} />)));
  act(() => mockPages.at(-1)!.onMessage!('{"type":"ready"}'));
  const first = mockPages.at(-1)!.html;
  expect(first).toContain('USGS');
  // The screen redraws each second, and the trail may be read again as a new object.
  for (let i = 1; i <= 5; i++) act(() => tree.update(<LiveTopo trailId="t" path={path()} points={Array.from({ length: i + 1 }, (_, k) => point(k))} />));
  expect(new Set(mockPages.map((page) => page.html)).size).toBe(1);
  expect(mockMounts).toBe(1);
  expect(JSON.parse(mockPages.at(-1)!.send!.message).state.me.at).toEqual([-118, 36.005]);
  act(() => tree.unmount());
});
