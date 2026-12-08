import { MapPin } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { PLACE_MAX, placeHits, type PlaceHit } from '@/lib/placeLabel';
import { fonts } from '@/theme/tokens';

const WAIT_MS = 250;
const MIN_CHARS = 2;

/** Towns matching what's typed, nearest to `near` first; empty offline. */
function usePlaceSearch(query: string, near: readonly number[] | null): PlaceHit[] {
  const [hits, setHits] = useState<PlaceHit[]>([]);
  const q = query.trim();
  const lon = near?.[0];
  const lat = near?.[1];
  useEffect(() => {
    const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
    if (!token || q.length < MIN_CHARS) {
      setHits([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        q,
        types: 'place,locality',
        autocomplete: 'true',
        limit: '5',
        access_token: token,
      });
      if (lon != null && lat != null) params.set('proximity', `${lon},${lat}`);
      fetch(`https://api.mapbox.com/search/geocode/v6/forward?${params}`, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => setHits(placeHits(json)))
        .catch(() => {
          if (!controller.signal.aborted) setHits([]);
        });
    }, WAIT_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, lon, lat]);
  return hits;
}

interface PlaceSearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  /** A town picked from the list. */
  onPick: (label: string) => void;
  /** [lon, lat] to rank nearby towns first. */
  near?: readonly number[] | null;
  autoFocus?: boolean;
}

/** Type a town and pick it: "North Bend, WA". What's typed still counts if nothing matches. */
export function PlaceSearchField({ value, onChangeText, onPick, near = null, autoFocus }: PlaceSearchFieldProps) {
  const c = useColors();
  const [picked, setPicked] = useState<string | null>(null);
  const hits = usePlaceSearch(value === picked ? '' : value, near);

  return (
    <View>
      <TextInput
        value={value}
        onChangeText={(text) => {
          setPicked(null);
          onChangeText(text);
        }}
        autoFocus={autoFocus}
        placeholder="Search a city or town"
        placeholderTextColor={c.fgFaint}
        maxLength={PLACE_MAX + 10}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        accessibilityLabel="Trail location"
        style={{
          height: 48,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: c.raised,
          backgroundColor: c.surface,
          paddingHorizontal: 14,
          color: c.fg,
          fontFamily: fonts.ui,
          fontSize: 16,
        }}
      />
      {hits.map((hit) => (
        <Pressable
          key={hit.id}
          accessibilityRole="button"
          accessibilityLabel={hit.label}
          onPress={() => {
            setPicked(hit.label);
            onPick(hit.label);
          }}
          style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              paddingVertical: 11,
              paddingHorizontal: 4,
              borderBottomWidth: 1,
              borderBottomColor: c.raised,
            }}
          >
            <MapPin size={15} strokeWidth={1.9} color={c.fgMuted} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, color: c.fg, fontFamily: fonts.uiSemibold }} numberOfLines={1}>
                {hit.label}
              </Text>
              {hit.detail ? (
                <Text style={{ marginTop: 1, fontSize: 12, color: c.fgMuted, fontFamily: fonts.ui }} numberOfLines={1}>
                  {hit.detail}
                </Text>
              ) : null}
            </View>
          </View>
        </Pressable>
      ))}
    </View>
  );
}
