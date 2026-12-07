import { Text, View } from 'react-native';
import Animated, { FadeIn, FadeInLeft, useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Goat } from '@/components/opening/Goat';
import { useColors } from '@/hooks/useColors';
import { withAlpha } from '@/theme/color';
import { fonts } from '@/theme/tokens';

/**
 * The mascot explaining something: the goat peeks over a rock and talks in
 * speech bubbles, one after another, like a message thread. Used wherever a
 * screen would otherwise put a stock icon over a line of text.
 */
export function GoatSays({
  lines,
  title,
  size = 96,
  play = true,
  align = 'left',
}: {
  /** One bubble each, in order. */
  lines: string[];
  /** Optional bold first line inside the first bubble. */
  title?: string;
  /** The goat's drawn size; the peek window is a little shorter, cut at the scarf. */
  size?: number;
  play?: boolean;
  /** 'center' stacks the goat above the bubbles, for empty states. */
  align?: 'left' | 'center';
}) {
  const c = useColors();
  const reduce = useReducedMotion();
  const peekH = Math.round(size * 0.86);
  const bubbleIn = (i: number) =>
    reduce || !play ? FadeIn.duration(1) : (align === 'center' ? FadeIn : FadeInLeft).delay(650 + i * 420).duration(320);

  const goat = (
    <View
      style={{ width: size, height: peekH, overflow: 'hidden', borderBottomLeftRadius: 12, borderBottomRightRadius: 12 }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={{ position: 'absolute', left: 0, top: -size * 0.04 }}>
        <Goat size={size} play={play} />
      </View>
      {/* The rock it stands behind, in the trail brown, with a little snow. */}
      <Svg width={size} height={peekH} viewBox="0 0 100 86" style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
        <Path d="M0 86 L0 79 C14 73 30 71 50 72 C70 71 86 73 100 79 L100 86Z" fill={c.climb} />
        <Path d="M30 73.4 C40 71.6 60 71.6 70 73.4 L64 75.4 L57 73.8 L50 76 L43 73.8 L36 75.6Z" fill={withAlpha('#FFFFFF', 0.9)} />
      </Svg>
    </View>
  );

  const bubbles = (
    <View style={{ flex: align === 'center' ? undefined : 1, gap: 8, alignSelf: align === 'center' ? 'stretch' : 'auto' }}>
      {lines.map((line, i) => (
        <Animated.View key={line} entering={bubbleIn(i)} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          {/* The first bubble's tail points at the goat. */}
          {i === 0 && align === 'left' ? (
            <View style={{ width: 12, height: 12, marginTop: 16, marginRight: -7, backgroundColor: c.surface, borderLeftWidth: 1, borderBottomWidth: 1, borderColor: c.raised, transform: [{ rotate: '45deg' }], zIndex: 1 }} />
          ) : null}
          <View
            style={{
              flex: 1,
              backgroundColor: c.surface,
              borderWidth: 1,
              borderColor: c.raised,
              borderRadius: 18,
              borderTopLeftRadius: i === 0 && align === 'left' ? 6 : 18,
              paddingHorizontal: 14,
              paddingVertical: 10,
              marginLeft: i === 0 || align === 'center' ? 0 : 5,
            }}
          >
            {i === 0 && title ? (
              <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15, marginBottom: 2, textAlign: align === 'center' ? 'center' : 'left' }}>
                {title}
              </Text>
            ) : null}
            <Text style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, textAlign: align === 'center' ? 'center' : 'left' }}>{line}</Text>
          </View>
        </Animated.View>
      ))}
    </View>
  );

  if (align === 'center') {
    return (
      <View accessible accessibilityLabel={[title, ...lines].filter(Boolean).join(' ')} style={{ alignItems: 'center', gap: 10 }}>
        {goat}
        {bubbles}
      </View>
    );
  }
  return (
    <View accessible accessibilityLabel={[title, ...lines].filter(Boolean).join(' ')} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
      {goat}
      {bubbles}
    </View>
  );
}
