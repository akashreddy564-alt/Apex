import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SearchField } from '@/components/search/SearchField';
import { SearchMap } from '@/components/search/SearchMap';
import { SearchResults, type Search } from '@/components/search/SearchResults';
import { SearchStart } from '@/components/search/SearchStart';
import { useColors } from '@/hooks/useColors';
import { useHere } from '@/hooks/useHere';
import { useOpenTrail } from '@/hooks/useOpenTrail';
import { CATALOG_CREDIT } from '@/lib/catalog';
import { chipFilters, NO_CHIPS } from '@/lib/searchChips';
import { cleanQuery } from '@/lib/searchLabels';
import { useRecentSearches } from '@/stores/recentSearchStore';
import { displayXL } from '@/theme/tokens';

const MIN_LETTERS = 2;
/** When the screen's arrival isn't reported (web), focus after this long. */
const ARRIVAL_MS = 600;

const typedSearch = (text: string, now = false): Search => ({ text, chips: NO_CHIPS, now });

/** Focuses the field once the screen has slid in: the keyboard would make the slide stutter. */
function useFocusOnArrival(wanted: boolean) {
  const field = useRef<TextInput>(null);
  const navigation = useNavigation<{
    addListener: (event: 'transitionEnd', run: (e: { data: { closing: boolean } }) => void) => () => void;
  }>();
  useEffect(() => {
    if (!wanted) return;
    let done = false;
    const focus = () => {
      if (done) return;
      done = true;
      field.current?.focus();
    };
    const timer = setTimeout(focus, ARRIVAL_MS);
    const stop = navigation.addListener('transitionEnd', (e) => {
      if (!e.data.closing) focus();
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [navigation, wanted]);
  return field;
}

/** Trail search: /trails, /trails?focus=1 with the keyboard up, /trails?q=Denver to search at once. */
export default function TrailsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string | string[]; focus?: string | string[] }>();
  const q = cleanQuery(params.q);
  const field = useFocusOnArrival(cleanQuery(params.focus) === '1');
  const here = useHere();
  const opener = useOpenTrail();
  const remember = useRecentSearches((s) => s.add);

  const [search, setSearch] = useState<Search>(() => typedSearch(q, true));
  const list = useRef<ScrollView>(null);
  const { cancel } = opener;
  const show = useCallback((next: Search) => {
    cancel();
    setSearch(next);
    list.current?.scrollTo?.({ y: 0, animated: false });
  }, [cancel]);
  // A new link while the screen is open.
  useEffect(() => {
    if (!q) return;
    cancel();
    setSearch((was) => (was.text === q ? was : typedSearch(q, true)));
  }, [q, cancel]);

  const filters = useMemo(() => chipFilters(search.chips), [search.chips]);
  const searching = search.text.trim().length >= MIN_LETTERS;

  return (
    <View className="flex-1 bg-bg" style={{ paddingBottom: insets.bottom }}>
      <ScrollView
        ref={list}
        contentContainerStyle={{ paddingBottom: 32 }}
        // The field stays in reach above a long list.
        stickyHeaderIndices={[1]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
      >
        <View className="border-b border-raised px-4 pb-4 pt-2">
          <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={{ ...displayXL, color: c.fg }}>Trails</Text>
        </View>
        <SearchField
          field={field}
          value={search.text}
          onChangeText={(text) => {
            // Setting the field to a tapped place's name isn't typing.
            if (text !== search.text) show(typedSearch(text));
          }}
          onSubmit={() => {
            if (!searching) return;
            remember(search.text);
            setSearch({ ...search, now: true });
          }}
        />
        <View style={{ paddingHorizontal: 14 }}>
          <SearchMap onOpen={opener.open} />
          {searching ? (
            <SearchResults
              search={search}
              filters={filters}
              here={here}
              opener={opener}
              onSearch={(next) => {
                if (next.text === search.text) {
                  setSearch(next);
                  return;
                }
                Keyboard.dismiss();
                show(next);
              }}
            />
          ) : (
            <SearchStart
              here={here}
              opener={opener}
              onSearch={(text, chips = NO_CHIPS) => {
                Keyboard.dismiss();
                show({ text, chips, now: true });
              }}
            />
          )}
          <Text className="pt-5 font-ui text-[11px] text-fg-muted">{CATALOG_CREDIT}</Text>
        </View>
      </ScrollView>
    </View>
  );
}
