import { useId } from 'react';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { MIST_FAR, MIST_NEAR, SKY_BOTTOM, SKY_TOP, mistPath } from '@/lib/peakline/ridge';

/** The web build has no Skia, so the same sky is SVG. See Sky.tsx. */
export function Sky({ width, height }: { width: number; height: number }) {
  const id = useId().replace(/:/g, '');
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={SKY_TOP} />
          <Stop offset="1" stopColor={SKY_BOTTOM} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill={`url(#${id})`} />
      <Path d={mistPath(width, height, width < 180 ? 8 : 16)} fill={MIST_FAR} />
      <Path d={mistPath(width, height, width < 180 ? 20 : 36)} fill={MIST_NEAR} />
    </Svg>
  );
}
