import { BadgeCheck } from 'lucide-react-native';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { SymbolIcon } from '@/components/SymbolIcon';
import { useColors } from '@/hooks/useColors';
import { usePersonOrgs } from '@/hooks/useOrganizations';
import { schoolColors, schoolInk } from '@/lib/schoolColors';
import { withAlpha } from '@/theme/color';
import { fonts } from '@/theme/tokens';

/**
 * A verified school or company under someone's @username, e.g. "Georgia Tech",
 * set in the school's own colors: the words in one, the seal and a stripe in
 * the other. `center` (a profile) draws it as a pill. Shows for yourself and
 * friends; draws nothing otherwise.
 */
export function OrgLabel({
  personId,
  size = 13,
  center = false,
  style,
}: {
  personId: string | null | undefined;
  size?: number;
  center?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const names = usePersonOrgs(personId);
  if (names.length === 0) return null;
  return (
    <View
      accessibilityLabel={`Verified: ${names.join(', ')}`}
      style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignSelf: center ? 'center' : 'flex-start', justifyContent: center ? 'center' : 'flex-start' }, style]}
    >
      {names.map((name) => {
        const ink = schoolInk(schoolColors(name), center ? c.bg : c.surface, c.accent);
        return (
          <View
            key={name}
            style={
              center
                ? { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: withAlpha(ink.text, 0.08), borderWidth: 1.5, borderColor: ink.mark }
                : { flexDirection: 'row', alignItems: 'center', gap: 4 }
            }
          >
            <SymbolIcon name="checkmark.seal.fill" fallback={BadgeCheck} size={size + 1} color={ink.mark} />
            <Text style={{ color: ink.text, fontFamily: fonts.uiSemibold, fontSize: size }} numberOfLines={1}>
              {name}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
