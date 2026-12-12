import { useEffect, useState } from 'react';

import { useTrailCache } from '@/stores/trailCache';

/** True once the saved trails (yours and the catalog) have been read from disk. */
export function useTrailsReady(): boolean {
  const persist = useTrailCache.persist;
  const [ready, setReady] = useState(() => persist?.hasHydrated?.() ?? true);
  useEffect(() => {
    if (ready || !persist) return;
    if (persist.hasHydrated()) {
      setReady(true);
      return;
    }
    return persist.onFinishHydration(() => setReady(true));
  }, [persist, ready]);
  return ready;
}
