import { Text } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { fonts } from '@/theme/tokens';

/** The heading over a list of trails. */
export function SectionTitle({ children }: { children: string }) {
  const c = useColors();
  return (
    <Text accessibilityRole="header" style={{ marginTop: 22, marginBottom: 2, color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>
      {children}
    </Text>
  );
}

/** A sentence between lists: nothing found, or something Apex can't answer. */
export function Note({ children }: { children: string }) {
  const c = useColors();
  return <Text style={{ paddingTop: 14, color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 }}>{children}</Text>;
}
