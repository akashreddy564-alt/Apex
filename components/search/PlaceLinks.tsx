import { Clock, MapPin, X } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import type { SearchPlace } from '@/lib/searchPlaces';
import { fonts } from '@/theme/tokens';

interface LinkRowProps {
  icon: 'place' | 'recent';
  label: string;
  onPress: () => void;
  onRemove?: () => void;
}

/** One line to tap: a place, or a recent search with its remove button. */
export function LinkRow({ icon, label, onPress, onRemove }: LinkRowProps) {
  const c = useColors();
  const Icon = icon === 'place' ? MapPin : Clock;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.raised }}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ flex: 1, minHeight: 48 }}>
        {({ pressed }) => (
          <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 10, opacity: pressed ? 0.7 : 1 }}>
            <Icon size={16} strokeWidth={1.9} color={c.fgMuted} />
            <Text style={{ flex: 1, color: c.fg, fontFamily: fonts.uiMedium, fontSize: 15 }} numberOfLines={2}>
              {label}
            </Text>
          </View>
        )}
      </Pressable>
      {onRemove ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${label}`}
          onPress={onRemove}
          // The icon's own edge is 4 points in, so this lines it up with "Clear".
          style={{ width: 48, height: 48, marginRight: -4, alignItems: 'flex-end', justifyContent: 'center' }}
        >
          <X size={16} strokeWidth={2} color={c.fgMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** "Denver, CO", with "Also: Denver, NC · Denver, PA" under it. */
export function PlaceHeading({ title, also, onPick }: { title: string; also: SearchPlace[]; onPick: (place: SearchPlace) => void }) {
  const c = useColors();
  const muted = { color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 } as const;
  return (
    <View style={{ paddingTop: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <MapPin size={20} strokeWidth={2} color={c.climb} />
        <Text accessibilityRole="header" style={{ flex: 1, color: c.fg, fontFamily: fonts.display, fontSize: 22 }}>
          {title}
        </Text>
      </View>
      {also.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
          <Text style={[muted, { marginRight: 6 }]}>Also:</Text>
          {also.map((place, i) => (
            // A long name takes a line of its own and wraps there; the dot stays with the name before it.
            <View key={place.id} style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1, maxWidth: '100%' }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={place.label}
                onPress={() => onPick(place)}
                style={{ minHeight: 44, minWidth: 44, flexShrink: 1, justifyContent: 'center' }}
              >
                {({ pressed }) => (
                  <Text style={{ color: c.climb, opacity: pressed ? 0.7 : 1, fontFamily: fonts.uiMedium, fontSize: 14 }}>{place.label}</Text>
                )}
              </Pressable>
              {i < also.length - 1 ? <Text style={[muted, { marginHorizontal: 6 }]}>·</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
