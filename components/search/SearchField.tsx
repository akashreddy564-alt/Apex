import { Search, X } from 'lucide-react-native';
import type { RefObject } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { QUERY_MAX } from '@/lib/searchLabels';
import { fonts } from '@/theme/tokens';

interface SearchFieldProps {
  field: RefObject<TextInput | null>;
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
}

export function SearchField({ field, value, onChangeText, onSubmit }: SearchFieldProps) {
  const c = useColors();
  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 12, backgroundColor: c.bg }}>
      <View
        style={{
          height: 48,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: c.raised,
          backgroundColor: c.surface,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingLeft: 14,
        }}
      >
        <Search size={18} strokeWidth={1.75} color={c.fgMuted} />
        <TextInput
          ref={field}
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          placeholder="Search a city, park or trail"
          placeholderTextColor={c.fgMuted}
          maxLength={QUERY_MAX}
          maxFontSizeMultiplier={1.4}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search trails"
          style={{ flex: 1, height: 46, color: c.fg, fontFamily: fonts.ui, fontSize: 16 }}
        />
        {value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => {
              onChangeText('');
              field.current?.focus();
            }}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <X size={18} strokeWidth={2} color={c.fgMuted} />
          </Pressable>
        ) : (
          <View style={{ width: 4 }} />
        )}
      </View>
    </View>
  );
}
