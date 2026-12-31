import { useId, useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { lacksPlace } from '@/lib/placeLabel';
import { patchHill, patchTone } from '@/lib/trailPatch';
import { rankMetals } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

const CLOTH = '#F7F1E4';
const SUN = '#E9C98F';

/**
 * The sewn patch a hike earns: its trail's elevation profile as a hill, in its
 * state's color. Your top three get a metal rim. Decorative; the card names the trail.
 */
export function TrailPatch({ trail, rank, size }: { trail: Trail | null; rank: number | null; size: number }) {
  const id = `patch${useId().replace(/:/g, '')}`;
  const hill = useMemo(() => patchHill(trail?.elevation_profile), [trail?.elevation_profile]);
  const tone = patchTone(trail && !lacksPlace(trail) ? trail.region : null);
  const metal = rank != null ? rankMetals[rank - 1] : undefined;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="trail-patch">
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <ClipPath id={`${id}c`}>
            <Circle cx={50} cy={50} r={31} />
          </ClipPath>
          {metal ? (
            <LinearGradient id={`${id}m`} x1="0.1" y1="0" x2="0.9" y2="1">
              <Stop offset="0" stopColor={metal.light} />
              <Stop offset="0.5" stopColor={metal.body} />
              <Stop offset="1" stopColor={metal.deep} />
            </LinearGradient>
          ) : null}
        </Defs>
        <Circle cx={50} cy={50} r={49} fill={metal ? `url(#${id}m)` : tone} />
        <Circle cx={50} cy={50} r={metal ? 43 : 45} fill={tone} />
        <Circle cx={50} cy={50} r={metal ? 41 : 45} fill="none" stroke="#FFFFFF" strokeWidth={1.1} strokeDasharray="3 2.4" opacity={0.6} />
        <G transform="translate(-9 -9) scale(1.18)">
          <Circle cx={50} cy={50} r={32} fill={CLOTH} />
          <G clipPath={`url(#${id}c)`}>
            <Circle cx={66} cy={36} r={5.5} fill={metal ? metal.body : SUN} />
            <Path d={hill} fill={tone} />
          </G>
        </G>
      </Svg>
    </View>
  );
}
