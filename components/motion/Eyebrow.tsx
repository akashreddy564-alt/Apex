import { Platform, Text } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

/**
 * Android uppercases with the phone's language, so on a Turkish phone "this"
 * became "THİS". There it's uppercased in English; iOS keeps the style.
 */
const UPPER_IN_JS = Platform.OS === 'android';

/** A small mono label above a heading or number. */
export function Eyebrow({ children }: { children: string }) {
  const c = useColors();
  return (
    <Text
      style={{
        fontFamily: fonts.mono,
        fontSize: 10,
        letterSpacing: 1.6,
        textTransform: UPPER_IN_JS ? 'none' : 'uppercase',
        color: c.fgMuted,
      }}
      accessibilityLabel={children}
      maxFontSizeMultiplier={1.6}
    >
      {UPPER_IN_JS ? children.toLocaleUpperCase('en-US') : children}
    </Text>
  );
}
