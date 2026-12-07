import * as Updates from 'expo-updates';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { fetchIfNew, launchCheck, shouldCheckOnResume } from '@/lib/launchUpdate';
import type { PersistedHike } from '@/lib/activeHike';

/**
 * Applies a new instant update on the first open (see lib/launchUpdate.ts).
 * Returns false while the launch check runs, so the splash stays up; it never
 * takes longer than the launch limit. Coming back to the app only downloads.
 */
export function useAppUpdates(hikeReady: Promise<PersistedHike | null>): boolean {
  const [settled, setSettled] = useState(!Updates.isEnabled);
  const lastCheck = useRef(Date.now());

  useEffect(() => {
    if (!Updates.isEnabled) return;
    let live = true;
    void launchCheck(Updates, async () => Boolean(await hikeReady)).then((result) => {
      if (live && result !== 'reloading') setSettled(true);
    });
    return () => {
      live = false;
    };
  }, [hikeReady]);

  useEffect(() => {
    if (!Updates.isEnabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !shouldCheckOnResume(lastCheck.current, Date.now())) return;
      lastCheck.current = Date.now();
      // Download only: it starts on the next launch, never mid-hike or mid-onboarding.
      void fetchIfNew(Updates).catch(() => undefined);
    });
    return () => sub.remove();
  }, []);

  return settled;
}
