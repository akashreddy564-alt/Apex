import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { askForFullAccess, notificationAccess, type NotificationAccess } from '@/lib/nudgeScheduler';

/** Whether a warning can make a sound with the phone locked. Read again on return, as it changes in the phone's Settings. */
export function useNotificationAccess(active: boolean): { silent: boolean; ask: () => void } {
  const [access, setAccess] = useState<NotificationAccess | null>(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    const check = () =>
      void notificationAccess()
        .then((next) => live && setAccess(next))
        .catch(() => undefined);
    check();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => {
      live = false;
      sub.remove();
    };
  }, [active]);

  const ask = useCallback(() => {
    // Once it's been refused, only the phone's own Settings can turn it on.
    if (access === 'denied') void Linking.openSettings();
    else void askForFullAccess().then(setAccess).catch(() => undefined);
  }, [access]);
  return { silent: active && access !== null && access !== 'full' && access !== 'unsupported', ask };
}
