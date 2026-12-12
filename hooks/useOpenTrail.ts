import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ensureTrail } from '@/lib/catalogRemote';
import { useTrailCache } from '@/stores/trailCache';

export interface OpenTrail {
  open: (id: string) => void;
  /** The trail being fetched. */
  opening: string | null;
  /** The last trail that didn't open. */
  failed: string | null;
}

/** Opens a trail's page, fetching the trail first when it isn't on the phone. */
export function useOpenTrail(): OpenTrail {
  const router = useRouter();
  const [opening, setOpening] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const open = useCallback(
    (id: string) => {
      setFailed(null);
      if (useTrailCache.getState().trails.some((trail) => trail.id === id)) {
        router.push(`/trail/${id}`);
        return;
      }
      setOpening(id);
      void ensureTrail(id)
        .catch(() => null)
        .then((trail) => {
          // Left the screen while it loaded.
          if (!live.current) return;
          setOpening(null);
          if (trail) router.push(`/trail/${trail.id}`);
          else setFailed(id);
        });
    },
    [router],
  );
  return { open, opening, failed };
}
