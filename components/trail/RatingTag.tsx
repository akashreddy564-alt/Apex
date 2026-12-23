import { StyleSheet, Text, View } from 'react-native';

import { useColors, useResolvedAppearance } from '@/hooks/useColors';
import type { DifficultyRating } from '@/lib/trailDifficulty';
import { difficultyRamp, fonts, photoPill } from '@/theme/tokens';

/**
 * A trail's difficulty in one word or two, with its color as a dot so the text
 * keeps full contrast. `onPhoto` puts it in the dark pill used over pictures.
 */
export function RatingTag({
  rating,
  onPhoto = false,
  small = false,
}: {
  rating: DifficultyRating;
  onPhoto?: boolean;
  /** For narrow cards, so "Moderately strenuous" fits whole. */
  small?: boolean;
}) {
  const c = useColors();
  const appearance = useResolvedAppearance();
  const dot = difficultyRamp[onPhoto ? 'dark' : appearance][rating.level];
  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: small ? 5 : 6 },
        onPhoto && {
          paddingHorizontal: small ? 7 : 9,
          paddingVertical: 4,
          borderRadius: 999,
          backgroundColor: photoPill.fill,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: photoPill.border,
        },
      ]}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />
      <Text numberOfLines={1} maxFontSizeMultiplier={small ? 1.1 : undefined} style={{ flexShrink: 1, color: onPhoto ? photoPill.text : c.fg2, fontFamily: fonts.uiSemibold, fontSize: small ? 11 : 12 }}>
        {rating.label}
      </Text>
    </View>
  );
}
