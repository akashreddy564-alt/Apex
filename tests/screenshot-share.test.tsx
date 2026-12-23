import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { useScreenshotShare } from '@/hooks/useScreenshotShare';

let mockNative: object | null = {};
jest.mock('expo', () => ({ requireOptionalNativeModule: () => mockNative }));
let mockShot: (() => void) | null = null;
const mockRemove = jest.fn(() => { mockShot = null; });
jest.mock('expo-screen-capture', () => ({
  addScreenshotListener: (listener: () => void) => {
    mockShot = listener;
    return { remove: mockRemove };
  },
}));

const onShot = jest.fn();
function Screen({ active }: { active: boolean }) {
  useScreenshotShare(active, onShot);
  return null;
}
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 60)); });

beforeEach(() => {
  mockNative = {};
  mockShot = null;
  onShot.mockClear();
});

it('opens the poster after a screenshot, only while the hike is on screen', async () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<Screen active />); });
  await settle();
  mockShot!();
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(onShot).toHaveBeenCalledTimes(1);
  act(() => tree.update(<Screen active={false} />));
  expect(mockRemove).toHaveBeenCalled();
  expect(mockShot).toBeNull();
  act(() => tree.unmount());
});

it('does nothing on a build without the listener', async () => {
  mockNative = null;
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<Screen active />); });
  await settle();
  expect(mockShot).toBeNull();
  act(() => tree.unmount());
});
