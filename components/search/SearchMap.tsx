import { useEffect } from 'react';
import { View } from 'react-native';

import { MapPill } from '@/components/trail/MapPill';
import { canShowMap, ResultsMap } from '@/components/search/ResultsMap';
import { SearchChip } from '@/components/search/SearchChip';
import { useSearchMap } from '@/stores/searchMapStore';

/**
 * The map at the top of Search, open as soon as Search is. One map for the
 * whole visit: the start page and every result only move its pins.
 */
export function SearchMap({ onOpen }: { onOpen: (id: string) => void }) {
  const { open, trails, center, setOpen, reset } = useSearchMap();
  useEffect(() => reset, [reset]);
  if (!canShowMap) return null;
  if (!open) {
    return (
      <View style={{ alignItems: 'flex-start' }}>
        <SearchChip label="Show map" pin onPress={() => setOpen(true)} />
      </View>
    );
  }
  return (
    <View>
      <ResultsMap trails={trails} center={center} onOpen={onOpen} />
      <MapPill label="Hide map" onPress={() => setOpen(false)} style={{ position: 'absolute', top: 10, right: 10, height: 34, borderRadius: 17, paddingHorizontal: 12 }} />
    </View>
  );
}
