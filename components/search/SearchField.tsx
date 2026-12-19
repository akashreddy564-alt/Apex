import { Search, X } from 'lucide-react-native';
import type { ReactNode, RefObject } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { QUERY_MAX } from '@/lib/searchLabels';
import { fonts } from '@/theme/tokens';

export const SEARCH_PROMPT = 'Search a city, park or trail';
export const searchText = { maxFontSizeMultiplier: 1.4, style: { fontFamily: fonts.ui, fontSize: 16 } };

/** The box and magnifier, here and on Home's search bar. */
export function SearchBox({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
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
      {children}
    </View>
  );
}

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
      <SearchBox>
        <TextInput
          ref={field}
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          placeholder={SEARCH_PROMPT}
          placeholderTextColor={c.fgMuted}
          maxLength={QUERY_MAX}
          maxFontSizeMultiplier={searchText.maxFontSizeMultiplier}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search trails"
          style={{ ...searchText.style, flex: 1, height: 46, color: c.fg }}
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
      </SearchBox>
    </View>
  );
}
