/**
 * Over-the-air updates without a close and reopen: while the splash screen is
 * still up, download a waiting update and restart into it, so the first thing
 * anyone sees is the newest app. A slow or offline check gives up and the app
 * opens as it is (the native check still applies it on the next launch).
 */
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

/** How long the splash waits for an update before the app opens anyway. */
export const UPDATE_BUDGET_MS = 3000;
/** Back from the background after this long, a waiting update applies too. */
export const RESUME_AWAY_MS = 10 * 60 * 1000;

export type UpdatesApi = Pick<
  typeof Updates,
  'isEnabled' | 'checkForUpdateAsync' | 'fetchUpdateAsync' | 'reloadAsync'
>;

const devOrWeb = (typeof __DEV__ !== 'undefined' && __DEV__) || Platform.OS === 'web';

/** True once it has started the restart into a new update; false means carry on. */
export async function applyWaitingUpdate(
  budgetMs: number = UPDATE_BUDGET_MS,
  api: UpdatesApi = Updates,
  skip: boolean = devOrWeb,
): Promise<boolean> {
  if (skip || !api.isEnabled) return false;
  const work = (async () => {
    const check = await api.checkForUpdateAsync();
    if (!check.isAvailable && !check.isRollBackToEmbedded) return false;
    const fetched = await api.fetchUpdateAsync();
    return fetched.isNew || fetched.isRollBackToEmbedded;
  })().catch(() => false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), budgetMs);
  });
  const ready = await Promise.race([work, timeout]);
  clearTimeout(timer);
  if (!ready) return false;
  try {
    await api.reloadAsync();
    return true;
  } catch {
    return false;
  }
}
