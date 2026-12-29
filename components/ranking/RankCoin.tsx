import { useId } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { fonts, rankMetals } from '@/theme/tokens';

function MetalGradient({ id, rank }: { id: string; rank: number }) {
  const metal = rankMetals[rank - 1]!;
  return (
    <Defs>
      <LinearGradient id={id} x1="0.1" y1="0" x2="0.9" y2="1">
        <Stop offset="0" stopColor={metal.light} />
        <Stop offset="0.5" stopColor={metal.body} />
        <Stop offset="1" stopColor={metal.deep} />
      </LinearGradient>
    </Defs>
  );
}

/** A gold, silver or bronze coin with the place on it. `showRank` hides the number while its peak draws. */
export function RankCoin({ rank, size, showRank = true }: { rank: number; size: number; showRank?: boolean }) {
  const id = `coin${useId().replace(/:/g, '')}`;
  const metal = rankMetals[rank - 1];
  if (!metal) return null;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 40 40" style={{ position: 'absolute' }}>
        <MetalGradient id={id} rank={rank} />
        <Circle cx={20} cy={20} r={19} fill={`url(#${id})`} stroke={metal.deep} strokeWidth={1} />
        <Circle cx={20} cy={20} r={15.2} fill="none" stroke={metal.light} strokeWidth={1.2} opacity={0.9} />
      </Svg>
      <Text
        allowFontScaling={false}
        style={{ color: metal.ink, fontFamily: fonts.displayExtraBold, fontSize: size * 0.5, lineHeight: size * 0.62, opacity: showRank ? 1 : 0, fontVariant: ['tabular-nums'] }}
      >
        {rank}
      </Text>
    </View>
  );
}

/** The metal behind a card, showing as a thin rim around it. */
export function MetalRim({ rank, width, height, radius }: { rank: number; width: number; height: number; radius: number }) {
  const id = `rim${useId().replace(/:/g, '')}`;
  return (
    <Svg width={width} height={height} style={{ position: 'absolute' }}>
      <MetalGradient id={id} rank={rank} />
      <Rect width={width} height={height} rx={radius} fill={`url(#${id})`} />
    </Svg>
  );
}
