import { TextInput } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { LIMITS } from '@/lib/sanitize';
import { fonts } from '@/theme/tokens';

export function HikeNotesField({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const c = useColors();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      multiline
      maxLength={LIMITS.notes.max}
      placeholder="Notes: the views, the hard part, what to bring next time"
      placeholderTextColor={c.fgMuted}
      accessibilityLabel="Notes"
      textAlignVertical="top"
      style={{
        minHeight: 92,
        maxHeight: 200,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: c.raised,
        backgroundColor: c.surface,
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 14,
        color: c.fg,
        fontFamily: fonts.ui,
        fontSize: 16,
        lineHeight: 22,
      }}
    />
  );
}
