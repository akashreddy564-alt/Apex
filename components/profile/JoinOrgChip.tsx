import { useRouter } from 'expo-router';
import { School } from 'lucide-react-native';
import { Pressable, Text } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { useMyOrganizations } from '@/hooks/useOrganizations';
import { fonts } from '@/theme/tokens';

/**
 * Your own profile only, and only while you're in no school or company: a
 * quiet dashed pill in the spot a verified badge would fill. Gone once you join.
 */
export function JoinOrgChip() {
  const c = useColors();
  const router = useRouter();
  const { organizations, loading, error } = useMyOrganizations();
  if (loading || error || organizations.length > 0) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add your school or work"
      onPress={() => router.push('/verify-org')}
      hitSlop={8}
      style={({ pressed }) => ({
        marginTop: 8,
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: c.border,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <School size={14} strokeWidth={1.8} color={c.fgMuted} />
      <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 13 }}>Add school or work</Text>
    </Pressable>
  );
}
