import { applyWaitingUpdate, type UpdatesApi } from '@/lib/launchUpdate';

const api = (over: Partial<Record<keyof UpdatesApi, unknown>> = {}) =>
  ({
    isEnabled: true,
    checkForUpdateAsync: jest.fn(async () => ({ isAvailable: true, isRollBackToEmbedded: false })),
    fetchUpdateAsync: jest.fn(async () => ({ isNew: true, isRollBackToEmbedded: false })),
    reloadAsync: jest.fn(async () => undefined),
    ...over,
  }) as unknown as UpdatesApi & { reloadAsync: jest.Mock; fetchUpdateAsync: jest.Mock };

it('downloads a waiting update and restarts into it', async () => {
  const a = api();
  await expect(applyWaitingUpdate(1000, a, false)).resolves.toBe(true);
  expect(a.reloadAsync).toHaveBeenCalledTimes(1);
});

it('opens as it is when there is no update', async () => {
  const a = api({ checkForUpdateAsync: jest.fn(async () => ({ isAvailable: false, isRollBackToEmbedded: false })) });
  await expect(applyWaitingUpdate(1000, a, false)).resolves.toBe(false);
  expect(a.fetchUpdateAsync).not.toHaveBeenCalled();
  expect(a.reloadAsync).not.toHaveBeenCalled();
});

it('opens as it is when offline', async () => {
  const a = api({ checkForUpdateAsync: jest.fn(async () => Promise.reject(new Error('offline'))) });
  await expect(applyWaitingUpdate(1000, a, false)).resolves.toBe(false);
  expect(a.reloadAsync).not.toHaveBeenCalled();
});

it('gives up after the budget instead of holding the splash', async () => {
  jest.useFakeTimers();
  const a = api({ fetchUpdateAsync: jest.fn(() => new Promise(() => undefined)) });
  const result = applyWaitingUpdate(3000, a, false);
  await jest.advanceTimersByTimeAsync(3000);
  await expect(result).resolves.toBe(false);
  expect(a.reloadAsync).not.toHaveBeenCalled();
  jest.useRealTimers();
});

it('follows a rollback to the built-in app', async () => {
  const a = api({
    checkForUpdateAsync: jest.fn(async () => ({ isAvailable: false, isRollBackToEmbedded: true })),
    fetchUpdateAsync: jest.fn(async () => ({ isNew: false, isRollBackToEmbedded: true })),
  });
  await expect(applyWaitingUpdate(1000, a, false)).resolves.toBe(true);
});

it('does nothing in development, on web, or with updates off', async () => {
  const a = api();
  await expect(applyWaitingUpdate(1000, a, true)).resolves.toBe(false);
  await expect(applyWaitingUpdate(1000, api({ isEnabled: false }), false)).resolves.toBe(false);
  expect(a.reloadAsync).not.toHaveBeenCalled();
});
