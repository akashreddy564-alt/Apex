import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Image } from 'react-native';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/hooks/useScreenshotShare', () => ({ useScreenshotShare: () => undefined }));
jest.mock('@/hooks/useTaggable', () => ({ useTaggable: () => [] }));
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file:///pick.jpg', width: 800, height: 600 }] })),
}));
jest.mock('@/lib/hikePhotos', () => ({
  persistHikePhoto: jest.fn(() => (mockHold ? new Promise((resolve) => mockUploads.push(resolve)) : Promise.resolve('sb:me/new.jpg'))),
  resolvePhotoUri: jest.fn(async () => 'https://signed/new.jpg'),
}));
const mockPushLog = jest.fn();
let mockHold = false;
const mockUploads: ((stored: string) => void)[] = [];
jest.mock('@/lib/remoteSync', () => ({ pushLog: (...args: unknown[]) => mockPushLog(...args) }));

/* eslint-disable import/first */
import { HikeDetailsSheet } from '@/components/log/HikeDetailsSheet';
import { useTrailCache } from '@/stores/trailCache';
/* eslint-enable import/first */

const log = {
  id: 'l1', user_id: 'me', trail_id: 't1', duration_seconds: 3600, photos: ['sb:me/old.jpg'],
  notes: null, recorded_path: null, created_at: new Date().toISOString(),
};

describe('hike details sheet photos', () => {
  it('adds a photo to a recorded hike and saves it with the details', async () => {
    useTrailCache.setState({ logs: [log as never] });
    let tree!: ReactTestRenderer;
    await act(async () => {
      tree = create(<HikeDetailsSheet logId="l1" onClose={jest.fn()} />);
    });
    expect(tree.root.findAllByType(Image)).toHaveLength(1);
    const add = tree.root.findAll((n) => n.props.accessibilityLabel === 'Add photo' && typeof n.props.onPress === 'function')[0]!;
    await act(async () => {
      add.props.onPress();
    });
    expect(tree.root.findAllByType(Image)).toHaveLength(2);
    const save = tree.root.findAll((n) => n.props.accessibilityLabel === 'Save hike details' && typeof n.props.onPress === 'function')[0]!;
    act(() => save.props.onPress());
    expect(useTrailCache.getState().logs[0]!.photos).toEqual(['sb:me/old.jpg', 'sb:me/new.jpg']);
    expect(mockPushLog).toHaveBeenCalledWith(expect.objectContaining({ photos: ['sb:me/old.jpg', 'sb:me/new.jpg'] }));
  });

  const byLabel = (tree: ReactTestRenderer, label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0]!;
  const photosOf = (id: string) => useTrailCache.getState().logs.find((l) => l.id === id)!.photos;

  describe('while a photo uploads', () => {
    beforeEach(() => {
      mockHold = true;
      mockUploads.length = 0;
      useTrailCache.setState({ logs: [log as never, { ...log, id: 'l2', photos: [] } as never] });
    });
    afterEach(() => { mockHold = false; });
    const open = async () => {
      let tree!: ReactTestRenderer;
      await act(async () => { tree = create(<HikeDetailsSheet logId="l1" onClose={jest.fn()} />); });
      await act(async () => byLabel(tree, 'Add photo').props.onPress());
      return tree;
    };

    it('still adds it to the hike when Save is tapped first', async () => {
      const tree = await open();
      act(() => byLabel(tree, 'Save hike details').props.onPress());
      act(() => tree.update(<HikeDetailsSheet logId={null} onClose={jest.fn()} />));
      await act(async () => mockUploads.shift()!('sb:me/late.jpg'));
      expect(photosOf('l1')).toEqual(['sb:me/old.jpg', 'sb:me/late.jpg']);
      expect(mockPushLog).toHaveBeenLastCalledWith(expect.objectContaining({ photos: ['sb:me/old.jpg', 'sb:me/late.jpg'] }));
    });

    it('drops it after Cancel, and never puts it on the next hike opened', async () => {
      const tree = await open();
      act(() => tree.update(<HikeDetailsSheet logId={null} onClose={jest.fn()} />));
      act(() => tree.update(<HikeDetailsSheet logId="l2" onClose={jest.fn()} />));
      await act(async () => mockUploads.shift()!('sb:me/late.jpg'));
      act(() => byLabel(tree, 'Save hike details').props.onPress());
      expect(photosOf('l1')).toEqual(['sb:me/old.jpg']);
      expect(photosOf('l2')).toEqual([]);
    });
  });
});
