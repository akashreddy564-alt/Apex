import { memo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useColors, useResolvedAppearance } from '@/hooks/useColors';
import { cardStyle } from '@/theme/tokens';

/** Flat and pale, from the welcome screen's range: back peak, front peak. */
const TINT = { light: ['#F7EEE8', '#EFDFD5'], dark: ['#241F1B', '#322822'] } as const;
/** Small enough to be the same size beside one- and two-digit counts on a 390-point phone. */
const W = 104;
const H = 32;
/** The box's bottom padding, so the peaks can stand on its edge. */
const FOOT = 8;
/** Smaller than this they stop reading as peaks, so the box goes without. */
const MIN_SCALE = 0.7;

/** A symmetric peak with a softly rounded tip, standing on the bottom edge. */
function peak(x: number, h: number): string {
  const slope = 1.5;
  const r = 4;
  const half = h * slope;
  return `M${x - half} ${H}L${x - r * slope} ${H - h + r}Q${x} ${H - h - r * 0.35} ${x + r * slope} ${H - h + r}L${x + half} ${H}Z`;
}
const BACK = peak(44, 29);
const FRONT = peak(72, 21);

/** How big the peaks can be in this much empty space; 0 when they don't fit clear of the buttons. */
export function peakScale(space: number): number {
  const scale = Math.min(1, space / W);
  return scale < MIN_SCALE ? 0 : scale;
}

/**
 * Two small neighboring peaks in the empty space between a post's comment and
 * save buttons. It takes whatever room the buttons leave, so it never sits
 * behind one.
 */
export const FeedPeaks = memo(function FeedPeaks() {
  const [back, front] = TINT[useResolvedAppearance()];
  const [space, setSpace] = useState(0);
  const scale = peakScale(space);
  return (
    <View
      testID="feed-peaks"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => setSpace(event.nativeEvent.layout.width)}
      style={{ flex: 1, alignSelf: 'stretch' }}
    >
      {scale > 0 ? (
        <Svg width={W * scale} height={H * scale} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', right: 0, bottom: -FOOT }}>
          <Path d={BACK} fill={back} />
          <Path d={FRONT} fill={front} />
        </Svg>
      ) : null}
    </View>
  );
});

/** The box around a post in a feed. */
export function FeedBox({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={{ ...cardStyle(c), paddingBottom: FOOT, overflow: 'hidden' }}>{children}</View>;
}
