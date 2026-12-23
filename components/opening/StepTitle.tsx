import { Text, View } from 'react-native';

import { openingType } from '@/components/opening/openingType';
import { useColors } from '@/hooks/useColors';

/** The label, question and one line of help at the top of a setup step. */
export function StepTitle({ eyebrow, title, body }: { eyebrow: string; title: string; body?: string }) {
  const c = useColors();
  return (
    <View>
      <Text style={{ ...openingType.eyebrow, color: c.fgMuted }}>{eyebrow}</Text>
      {/* Display type grows with the system text size only so far: at the largest sizes it wrapped a word per line. */}
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={{ ...openingType.title, color: c.fg, marginTop: 6 }}>
        {title}
      </Text>
      {body ? <Text maxFontSizeMultiplier={1.8} style={{ ...openingType.body, color: c.fgMuted, marginTop: 10 }}>{body}</Text> : null}
    </View>
  );
}
