import Svg, { Path, Rect } from 'react-native-svg';

import { RANGE, SKY, rangePath } from '@/lib/peakline/ridge';

/** The web build has no Skia. Same flat sky, straight horizon. See Sky.tsx. */
export function Sky({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
      <Rect x={0} y={0} width={width} height={height} fill={SKY} />
      <Path d={rangePath(width, height)} fill={RANGE} />
    </Svg>
  );
}
