import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ensureTrail } from '@/lib/catalogRemote';
import { useTrailCache } from '@/stores/trailCache';

export interface OpenTrail {
  open: (id: string) => void;
  /** Forgets a trail still being fetched: the hiker moved on. */
  cancel: () => void;
  /** The trail being fetched. */
  opening: string | null;
  /** The last trail that didn't open. */
  failed: string | null;
}

/** Opens a trail's page, once per visit to the screen, fetching the trail first when it isn't on the phone. */
export function useOpenTrail(): OpenTrail {
  const router = useRouter();
  const [opening, setOpening] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  /** Set from the tap until the screen is back, so a double tap doesn't open two pages. */
  const leaving = useRef(false);
  const fetching = useRef<object | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!fetching.current) leaving.current = false;
    }, []),
  );

  const cancel = useCallback(() => {
    setFailed(null);
    if (!fetching.current) return;
    fetching.current = null;
    leaving.current = false;
    setOpening(null);
  }, []);

  // Left the screen while a trail loaded.
  useEffect(
    () => () => {
      fetching.current = null;
    },
    [],
  );

  const open = useCallback(
    (id: string) => {
      if (leaving.current) return;
      leaving.current = true;
      setFailed(null);
      if (useTrailCache.getState().trails.some((trail) => trail.id === id)) {
        router.push(`/trail/${id}`);
        return;
      }
      const run = {};
      fetching.current = run;
      setOpening(id);
      void ensureTrail(id)
        .catch(() => null)
        .then((trail) => {
          if (fetching.current !== run) return;
          fetching.current = null;
          setOpening(null);
          if (trail) {
            router.push(`/trail/${trail.id}`);
            return;
          }
          leaving.current = false;
          setFailed(id);
        });
    },
    [router],
  );
  return { open, cancel, opening, failed };
}
