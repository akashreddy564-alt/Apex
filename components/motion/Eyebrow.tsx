import { Platform, Text } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

/**
 * Android uppercases with the phone's language, so on a Turkish phone "this"
 * became "THİS". There it's uppercased in English; iOS keeps the style.
 */
export const UPPER_IN_JS = Platform.OS === 'android';
export const upperTransform = UPPER_IN_JS ? ('none' as const) : ('uppercase' as const);
export const upperText = (s: string): string => (UPPER_IN_JS ? s.toLocaleUpperCase('en-US') : s);

/** A small mono label above a heading or number. */
export function Eyebrow({ children }: { children: string }) {
  const c = useColors();
  return (
    <Text
      style={{
        fontFamily: fonts.mono,
        fontSize: 10,
        letterSpacing: 1.6,
        textTransform: upperTransform,
        color: c.fgMuted,
      }}
      accessibilityLabel={children}
      maxFontSizeMultiplier={1.6}
    >
      {upperText(children)}
    </Text>
  );
}
