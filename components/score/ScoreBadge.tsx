import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { upperText, upperTransform } from '@/components/motion/Eyebrow';
import { useColors } from '@/hooks/useColors';
import type { ScoreStyle } from '@/lib/appearance';
import type { Bucket } from '@/lib/ranking';
import { scoreBadgeContent } from '@/lib/scoreBadge';
import { useSettings } from '@/stores/settingsStore';
import { fonts, minTypeSize, numericStyle } from '@/theme/tokens';

interface ScoreBadgeProps {
  bucket: Bucket;
  score: number;
  /** `lg` for posts and the trail page, `sm` for list rows. */
  size?: 'lg' | 'sm';
  /** Overrides the personal setting, for previews in Settings. */
  style?: ScoreStyle;
}

const PEAK_PATH = 'M2 38 L17 10 L23 18 L30 4 L44 38 Z';

/** A score in the person's chosen style: a bare number, a peak, or a trail blaze. */
export function ScoreBadge({ bucket, score, size = 'lg', style }: ScoreBadgeProps) {
  const c = useColors();
  const chosen = useSettings((s) => s.scoreStyle);
  const shape = style ?? chosen;
  const { value, label, tone } = scoreBadgeContent(bucket, score);
  const color = c[tone];
  const scale = size === 'lg' ? 1 : 0.75;
  const a11y = `${label}, ${value}`;

  if (shape === 'number') {
    return (
      <View accessible accessibilityLabel={a11y} style={{ alignItems: 'flex-end' }}>
        <Text
          style={{
            ...numericStyle('semibold'),
            color,
            fontSize: size === 'lg' ? 26 : 17,
            letterSpacing: -0.6,
          }}
        >
          {value}
        </Text>
        {size === 'lg' ? (
          <Text
            style={{
              color,
              fontFamily: fonts.uiSemibold,
              fontSize: minTypeSize,
              letterSpacing: 0.8,
              textTransform: upperTransform,
              marginTop: 2,
            }}
          >
            {upperText(label)}
          </Text>
        ) : null}
      </View>
    );
  }

  const fontSize = Math.max(minTypeSize, 13 * scale);

  if (shape === 'peak') {
    const w = 46 * scale;
    const h = 40 * scale;
    return (
      <View accessible accessibilityLabel={a11y} style={{ width: w, height: h, alignItems: 'center' }}>
        <Svg width={w} height={h} viewBox="0 0 46 40" style={{ position: 'absolute', top: 0 }}>
          <Path d={PEAK_PATH} fill={color} />
        </Svg>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={{
            position: 'absolute',
            bottom: 4 * scale,
            ...numericStyle('semibold'),
            color: c.bg,
            fontSize,
          }}
        >
          {value}
        </Text>
      </View>
    );
  }

  return (
    <View
      accessible
      accessibilityLabel={a11y}
      style={{
        minWidth: 30 * scale,
        height: 44 * scale,
        paddingHorizontal: 4,
        borderRadius: 3,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ rotate: '-2deg' }],
      }}
    >
      <Text
        numberOfLines={1}
        style={{ ...numericStyle('semibold'), color: c.bg, fontSize }}
      >
        {value}
      </Text>
    </View>
  );
}
