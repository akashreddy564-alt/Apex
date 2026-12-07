/**
 * Instant updates that apply on the first open, not the second.
 *
 * At launch, while the splash screen is still up: check, download, and reload
 * into the new update only if one arrived, all within a hard time limit. The
 * splash is still showing, so this never interrupts onboarding or anything
 * else the person is doing; it is skipped while a hike is recording.
 *
 * On resume: download only. The update starts on the next launch.
 */

export interface UpdatesApi {
  isEnabled: boolean;
  checkForUpdateAsync(): Promise<{ isAvailable: boolean }>;
  fetchUpdateAsync(): Promise<{ isNew: boolean }>;
  reloadAsync(): Promise<void>;
}

export const LAUNCH_LIMIT_MS = 2500;
export const RESUME_EVERY_MS = 30 * 60 * 1000;

export type LaunchResult = 'disabled' | 'none' | 'reloading' | 'kept-for-hike' | 'timeout' | 'error';

function timeout(ms: number): Promise<'timeout'> {
  return new Promise((resolve) => setTimeout(() => resolve('timeout'), ms));
}

/** Download the newest update if there is one. True when a new one is ready. */
export async function fetchIfNew(api: UpdatesApi): Promise<boolean> {
  const check = await api.checkForUpdateAsync();
  if (!check.isAvailable) return false;
  const fetched = await api.fetchUpdateAsync();
  return fetched.isNew;
}

/**
 * The launch check. Resolves when the splash may hide: no update, the time
 * limit passed, something failed, or a new update is being kept because a
 * hike is recording. Reloads (and never resolves usefully) otherwise.
 */
export async function launchCheck(
  api: UpdatesApi,
  hikeRecording: () => Promise<boolean>,
  limitMs = LAUNCH_LIMIT_MS,
): Promise<LaunchResult> {
  if (!api.isEnabled) return 'disabled';
  try {
    const result = await Promise.race([fetchIfNew(api), timeout(limitMs)]);
    if (result === 'timeout') return 'timeout';
    if (!result) return 'none';
    if (await hikeRecording()) return 'kept-for-hike';
    await api.reloadAsync();
    return 'reloading';
  } catch {
    return 'error';
  }
}

/** Whether a resume should look for an update: not more than every 30 minutes. */
export function shouldCheckOnResume(lastCheck: number, now: number): boolean {
  return now - lastCheck >= RESUME_EVERY_MS;
}
