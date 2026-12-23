import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, create } from 'react-test-renderer';

const mockEnsure = jest.fn((..._args: unknown[]) => Promise.resolve(null));
jest.mock('@/lib/catalogRemote', () => ({ ensureTrail: (id: string) => mockEnsure(id) }));

import { useActiveTrail } from '@/hooks/useActiveTrail';
import { useTrailCache } from '@/stores/trailCache';
import type { Trail } from '@/types/trail';

const trail = { id: 'whitney', name: 'Mount Whitney Trail' } as Trail;
let seen: Trail | null = null;
function Probe({ id, hydrated = true }: { id: string | null; hydrated?: boolean }) {
  seen = useActiveTrail(id, hydrated);
  return null;
}
const show = async (node: React.ReactElement) => {
  await act(async () => {
    create(node);
    await new Promise((r) => setTimeout(r, 10));
  });
};

it('gives the hiked trail back after a relaunch with no signal, and forgets it after the hike', async () => {
  useTrailCache.setState({ trails: [trail] });
  await show(<Probe id="whitney" />);
  // Relaunch: the cache has dropped it.
  useTrailCache.setState({ trails: [] });
  await show(<Probe id={null} hydrated={false} />);
  await show(<Probe id="whitney" />);
  expect(seen).toMatchObject(trail);
  expect(mockEnsure).not.toHaveBeenCalled();
  await show(<Probe id={null} />);
  expect(await AsyncStorage.getItem('apex-active-trail')).toBeNull();
});

it('asks the server when there is no copy', async () => {
  useTrailCache.setState({ trails: [] });
  await show(<Probe id="other" />);
  expect(mockEnsure).toHaveBeenCalledWith('other');
});
