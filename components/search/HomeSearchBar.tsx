import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Text } from 'react-native';

import { PressScale } from '@/components/motion';
import { SEARCH_PROMPT, SearchBox, searchText } from '@/components/search/SearchField';
import { useColors } from '@/hooks/useColors';

/** Looks like the search screen's field, and opens that screen with the keyboard up. */
export function HomeSearchBar() {
  const c = useColors();
  const router = useRouter();
  /** Set from the tap until Home is back, so a double tap opens one page. */
  const leaving = useRef(false);
  useFocusEffect(
    useCallback(() => {
      leaving.current = false;
    }, []),
  );
  return (
    <PressScale
      to={0.985}
      accessibilityRole="button"
      accessibilityLabel={SEARCH_PROMPT}
      onPress={() => {
        if (leaving.current) return;
        leaving.current = true;
        router.push('/trails?focus=1');
      }}
      style={{ marginHorizontal: 16, marginTop: 8 }}
    >
      <SearchBox>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          maxFontSizeMultiplier={searchText.maxFontSizeMultiplier}
          style={[searchText.style, { flex: 1, marginRight: 14, color: c.fgMuted }]}
        >
          {SEARCH_PROMPT}
        </Text>
      </SearchBox>
    </PressScale>
  );
}
