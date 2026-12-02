import { Canvas, Path, Rect, Skia } from '@shopify/react-native-skia';
import { View } from 'react-native';

import { RANGE, SKY, rangePath } from '@/lib/peakline/ridge';

/** Flat sky and a straight horizon. No gradient. */
export function Sky({ width, height }: { width: number; height: number }) {
  const range = Skia.Path.MakeFromSVGString(rangePath(width, height));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      <Canvas style={{ width, height }}>
        <Rect x={0} y={0} width={width} height={height} color={SKY} />
        {range ? <Path path={range} color={RANGE} /> : null}
      </Canvas>
    </View>
  );
}
