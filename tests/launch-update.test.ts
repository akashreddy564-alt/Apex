/** The splash waits on launchUpdate, so when it settles decides whether the intro is seen whole. */
const mockUpdates = {
  isEnabled: true,
  checkForUpdateAsync: jest.fn(),
  fetchUpdateAsync: jest.fn(),
  reloadAsync: jest.fn(),
};
jest.mock('expo-updates', () => mockUpdates);

const g = globalThis as unknown as { __DEV__: boolean };

/** Starts a launch and reports whether the splash may lift yet. */
function launch() {
  let settled = false;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { launchUpdate } = require('@/lib/launchUpdate') as typeof import('@/lib/launchUpdate');
    void launchUpdate.then(() => {
      settled = true;
    });
  });
  return () => settled;
}

beforeEach(() => {
  jest.useFakeTimers();
  g.__DEV__ = false;
  mockUpdates.checkForUpdateAsync.mockReset().mockResolvedValue({ isAvailable: true });
  mockUpdates.fetchUpdateAsync.mockReset().mockResolvedValue({ isNew: true });
  mockUpdates.reloadAsync.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  g.__DEV__ = true;
  jest.useRealTimers();
});

it('keeps the splash up once a reload has started', async () => {
  const settled = launch();
  await jest.advanceTimersByTimeAsync(1000);
  expect(mockUpdates.reloadAsync).toHaveBeenCalledTimes(1);
  expect(settled()).toBe(false);
});

it('still opens if the reload never happens', async () => {
  const settled = launch();
  await jest.advanceTimersByTimeAsync(5100);
  expect(settled()).toBe(true);
});

it('opens straight away when the reload fails or there is no update', async () => {
  mockUpdates.reloadAsync.mockRejectedValue(new Error('no'));
  const failed = launch();
  await jest.advanceTimersByTimeAsync(10);
  expect(failed()).toBe(true);

  mockUpdates.checkForUpdateAsync.mockResolvedValue({ isAvailable: false });
  const none = launch();
  await jest.advanceTimersByTimeAsync(10);
  expect(none()).toBe(true);
});

it('gives up on a slow check after 2.5 seconds', async () => {
  mockUpdates.checkForUpdateAsync.mockReturnValue(new Promise(() => undefined));
  const settled = launch();
  await jest.advanceTimersByTimeAsync(2400);
  expect(settled()).toBe(false);
  await jest.advanceTimersByTimeAsync(200);
  expect(settled()).toBe(true);
});
