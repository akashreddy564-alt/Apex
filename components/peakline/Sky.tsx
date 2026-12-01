import { Canvas, LinearGradient, Path, Rect, Skia, vec } from '@shopify/react-native-skia';
import { View } from 'react-native';

import { MIST_FAR, MIST_NEAR, SKY_BOTTOM, SKY_TOP, mistPath } from '@/lib/peakline/ridge';

/** Calm sky and two distant ranges, drawn on the UI thread. */
export function Sky({ width, height }: { width: number; height: number }) {
  const far = Skia.Path.MakeFromSVGString(mistPath(width, height, width < 180 ? 8 : 16));
  const near = Skia.Path.MakeFromSVGString(mistPath(width, height, width < 180 ? 20 : 36));
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      <Canvas style={{ width, height }}>
        <Rect x={0} y={0} width={width} height={height}>
          <LinearGradient start={vec(0, 0)} end={vec(0, height)} colors={[SKY_TOP, SKY_BOTTOM]} />
        </Rect>
        {far ? <Path path={far} color={MIST_FAR} /> : null}
        {near ? <Path path={near} color={MIST_NEAR} /> : null}
      </Canvas>
    </View>
  );
}
