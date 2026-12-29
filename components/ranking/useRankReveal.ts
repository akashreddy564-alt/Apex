import { useEffect, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

/** The rank stays hidden while the peak strokes in, then takes its place. */
const PEAK_HOLD_MS = 700;

export function useRankReveal(arriving: boolean): { rankOn: boolean; showPeak: boolean } {
  const reduceMotion = useReducedMotion();
  const [rankOn, setRankOn] = useState(!arriving || reduceMotion);
  useEffect(() => {
    if (!arriving || reduceMotion) {
      setRankOn(true);
      return;
    }
    setRankOn(false);
    const timer = setTimeout(() => setRankOn(true), PEAK_HOLD_MS);
    return () => clearTimeout(timer);
  }, [arriving, reduceMotion]);
  return { rankOn, showPeak: arriving && !reduceMotion && !rankOn };
}
