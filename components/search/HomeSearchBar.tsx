import { useFocusEffect, useRouter } from 'expo-router';
import { Search } from 'lucide-react-native';
import { useCallback, useRef } from 'react';
import { Pressable, Text } from 'react-native';

import { PressScale } from '@/components/motion';
import { SymbolIcon } from '@/components/SymbolIcon';
import { SEARCH_PROMPT, SearchBox, searchText } from '@/components/search/SearchField';
import { useColors } from '@/hooks/useColors';

/** Opens the search screen on its map, with the keyboard down so it doesn't cover it; a double tap opens one page. */
function useOpenSearch() {
  const router = useRouter();
  /** Set from the tap until Home is back. */
  const leaving = useRef(false);
  useFocusEffect(
    useCallback(() => {
      leaving.current = false;
    }, []),
  );
  return useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    router.push('/trails');
  }, [router]);
}

/** A magnifying glass for the top of Home, where a full bar would push the feed down. */
export function HomeSearchButton() {
  const c = useColors();
  const open = useOpenSearch();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={SEARCH_PROMPT}
      onPress={open}
      hitSlop={8}
      className="ml-auto items-center justify-center active:opacity-70"
      style={{ minHeight: 48, minWidth: 48 }}
    >
      <SymbolIcon name="magnifyingglass" fallback={Search} size={21} color={c.fg2} />
    </Pressable>
  );
}

/** Looks like the search screen's field, and opens that screen. */
export function HomeSearchBar() {
  const c = useColors();
  const open = useOpenSearch();
  return (
    <PressScale
      to={0.985}
      accessibilityRole="button"
      accessibilityLabel={SEARCH_PROMPT}
      onPress={open}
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
