import { MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { PlaceSearchField } from '@/components/log/PlaceSearchField';

import { useAuth } from '@/hooks/useAuth';
import { useColors } from '@/hooks/useColors';
import { isFriendTrail } from '@/lib/friendTrails';
import { cleanPlace, lacksPlace } from '@/lib/placeLabel';
import { pushTrail } from '@/lib/remoteSync';
import { useTrailCache } from '@/stores/trailCache';
import { cardStyle, fonts } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

/**
 * "Where is this?" on a trail you made. Search a town and pick it; it shows at
 * once here, on your hikes and in the feed.
 */
export function TrailPlaceField({ trail }: { trail: Trail }) {
  const c = useColors();
  const { session } = useAuth();
  const addTrail = useTrailCache((s) => s.addTrail);
  const missing = lacksPlace(trail);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(missing ? '' : trail.region);
  const mine = trail.source === 'user' && !isFriendTrail(trail, session?.user.id ?? null);

  // Towns near where the trail starts come first in the search.
  const start = trail.trailhead ?? trail.path.coordinates[0] ?? null;
  const open = missing || editing;

  if (!mine) return null;

  const place = cleanPlace(text);
  const save = (picked?: string) => {
    const region = picked ? cleanPlace(picked) : place;
    if (!region) return;
    const next = { ...trail, region, updated_at: new Date().toISOString() };
    addTrail(next);
    void pushTrail(next);
    setEditing(false);
  };

  if (!open) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Change location, ${trail.region}`}
        onPress={() => {
          setText(trail.region);
          setEditing(true);
        }}
        style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, alignSelf: 'flex-start' })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}>
          <MapPin size={14} strokeWidth={1.9} color={c.fgMuted} />
          <Text style={{ fontFamily: fonts.ui, fontSize: 13, color: c.fgMuted }}>Change location</Text>
        </View>
      </Pressable>
    );
  }

  return (
    <View style={[cardStyle(c), { gap: 10 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <MapPin size={16} strokeWidth={1.9} color={c.fg} />
        <Text style={{ fontFamily: fonts.uiSemibold, fontSize: 16, color: c.fg }}>Where is this?</Text>
      </View>
      <PlaceSearchField
        value={text}
        onChangeText={setText}
        onPick={(label) => {
          setText(label);
          save(label);
        }}
        near={start}
      />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {editing ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setEditing(false)}
            style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.8 : 1 })}
          >
            <View style={{ height: 46, borderRadius: 14, borderWidth: 1, borderColor: c.raised, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.uiSemibold, fontSize: 15, color: c.fg }}>Cancel</Text>
            </View>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !place }}
          disabled={!place}
          onPress={() => save()}
          style={({ pressed }) => ({ flex: 1, opacity: !place ? 0.45 : pressed ? 0.85 : 1 })}
        >
          <View style={{ height: 46, borderRadius: 14, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.uiSemibold, fontSize: 15, color: c.onAccent }}>Save location</Text>
          </View>
        </Pressable>
      </View>
    </View>
  );
}
