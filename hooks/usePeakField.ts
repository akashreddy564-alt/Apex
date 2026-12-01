import { useEffect, useState } from 'react';

import { fetchPeakField } from '@/lib/peakline/remote';
import { mockField, withPlayer, type PeakField } from '@/lib/peakline/field';

/** The live aggregate when signed in, otherwise the day's deterministic mock crowd. */
export function usePeakField(day: string, yours: number | null): PeakField {
  const [remote, setRemote] = useState<PeakField | null>(null);
  useEffect(() => {
    let cancel = false;
    setRemote(null);
    void fetchPeakField(day).then((field) => {
      if (!cancel) setRemote(field);
    });
    return () => {
      cancel = true;
    };
  }, [day, yours]);

  if (remote) {
    if (remote.yours == null && yours != null) return withPlayer(remote, yours);
    return remote;
  }
  const mock = mockField(day);
  return yours == null ? mock : withPlayer(mock, yours);
}
