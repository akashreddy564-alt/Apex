import { useMemo } from 'react';
import { View } from 'react-native';
import { Canvas, Path, Skia, usePathInterpolation } from '@shopify/react-native-skia';
import type { SharedValue } from 'react-native-reanimated';

import { SAGE } from '@/components/daily/theme';
import { ROCK_SHADE } from '@/lib/peakline/ridge';
import { SUMMIT_STROKE, profilePath, type ProfilePoint } from '@/lib/peakline/summit';

function skPath(points: readonly ProfilePoint[], base: number) {
  const path = Skia.Path.MakeFromSVGString(profilePath(points, base));
  if (!path) throw new Error('Peak Line could not build the summit outline.');
  return path;
}

/** One outline, interpolated on the UI thread from the columns to the mountain. */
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
  const from = useMemo(() => skPath(start, base), [base, start]);
  const to = useMemo(() => skPath(end, base), [base, end]);
  const path = usePathInterpolation(progress, [0, 1], [from, to]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      <Canvas style={{ width, height }}>
        <Path path={path} color={SAGE} style="fill" />
        <Path path={path} color={ROCK_SHADE} style="stroke" strokeWidth={SUMMIT_STROKE} strokeJoin="round" />
      </Canvas>
    </View>
  );
}
