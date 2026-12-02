import { useState } from 'react';
import { runOnJS, useAnimatedReaction, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { SAGE } from '@/components/daily/theme';
import { ROCK_SHADE } from '@/lib/peakline/ridge';
import { SUMMIT_STROKE, mixProfiles, profilePath, type ProfilePoint } from '@/lib/peakline/summit';

/**
 * Web has no Skia. The same samples are mixed by the same progress value, so
 * the outline matches the native interpolation. See SummitMorph.tsx.
 */
export function SummitMorph({
  progress,
  start,
  end,
  base,
  width,
  height,
}: {
  progress: SharedValue<number>;
  start: readonly ProfilePoint[];
  end: readonly ProfilePoint[];
  base: number;
  width: number;
  height: number;
}) {
  const [t, setT] = useState(() => progress.value);
  useAnimatedReaction(
    () => progress.value,
    (value) => {
      runOnJS(setT)(value);
    },
    [setT],
  );
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      <Path d={profilePath(mixProfiles(start, end, t), base)} fill={SAGE} stroke={ROCK_SHADE} strokeWidth={SUMMIT_STROKE} strokeLinejoin="round" />
    </Svg>
  );
}
