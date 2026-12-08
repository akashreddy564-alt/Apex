import { AppState } from 'react-native';
import * as Updates from 'expo-updates';

/** How long the splash waits to hear whether there's an update. */
const CHECK_MS = 2500;
/** Once one is found, how long it may take to download before we give up for this launch. */
const FETCH_MS = 10000;

function within<T>(ms: number, work: Promise<T>): Promise<T | 'timeout'> {
  return Promise.race([work, new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), ms))]);
}

/**
 * Updates land on the launch they're found, not the one after: while the splash
 * is still up, check, download and reload into the new bundle. Offline, slow or
 * failing checks fall through to the cached bundle, and the native ON_LOAD check
 * still applies the download next launch. Background launches (location updates
 * during a recorded hike) never reload.
 */
async function applyUpdateOnLaunch(): Promise<void> {
  if (__DEV__ || !Updates.isEnabled || AppState.currentState === 'background') return;
  try {
    const check = await within(CHECK_MS, Updates.checkForUpdateAsync());
    if (check === 'timeout' || !check.isAvailable) return;
    const fetched = await within(FETCH_MS, Updates.fetchUpdateAsync());
    if (fetched === 'timeout' || !fetched.isNew) return;
    await Updates.reloadAsync();
  } catch {
    // No network or a bad response: launch what we have.
  }
}

/** Started once at import, so the check runs alongside font loading. */
export const launchUpdate: Promise<void> = applyUpdateOnLaunch();
