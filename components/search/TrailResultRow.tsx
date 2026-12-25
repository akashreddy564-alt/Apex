import { Pressable, Text, View } from 'react-native';

import { ContourLoader } from '@/components/motion';
import { SaveButton } from '@/components/trail/SaveButton';
import { useColors } from '@/hooks/useColors';
import type { OpenTrail } from '@/hooks/useOpenTrail';
import { formatOptionalDistance } from '@/lib/format';
import type { Feature } from '@/lib/searchText';
import { awayLabel } from '@/lib/trailSearchRules';
import type { YourTrailStats } from '@/lib/yourTrailStats';
import { fonts } from '@/theme/tokens';

const TAGS: Record<Feature, string> = { summit: 'Summit', waterfall: 'Waterfall', lake: 'Lake' };

/** What a row shows: a search hit, or a trail the hiker added. */
export interface TrailRow {
  id: string;
  name: string;
  region: string;
  awayM?: number | null;
  tag?: Feature | null;
  /** "Added by Sam" */
  addedBy?: string | null;
}

interface TrailResultRowProps {
  trail: TrailRow;
  /** The hiker's own numbers for this trail. */
  yours?: YourTrailStats;
  opener: OpenTrail;
  onOpen: (id: string) => void;
}

/**
 * Name, then town, distance away and one tag. A hiked trail shows the hiker's
 * own distance instead. Catalog lengths are often wrong, so they never show.
 */
export function TrailResultRow({ trail, yours, opener, onOpen }: TrailResultRowProps) {
  const c = useColors();
  const hiked = yours?.distanceKm != null ? formatOptionalDistance(yours.distanceKm) : null;
  const away = hiked ? null : awayLabel(trail.awayM ?? null);
  const before = [trail.addedBy, trail.region].filter(Boolean);
  const after = [away, trail.tag && TAGS[trail.tag]].filter(Boolean);
  const label = [trail.name, ...before, hiked && `you hiked ${hiked}`, ...after].filter(Boolean).join(', ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.raised }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ busy: opener.opening === trail.id }}
        onPress={() => onOpen(trail.id)}
        disabled={opener.opening !== null}
        style={{ flex: 1, minHeight: 60 }}
      >
        {({ pressed }) => (
          <View style={{ minHeight: 60, opacity: pressed ? 0.7 : 1, justifyContent: 'center', paddingVertical: 11 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ flex: 1, fontSize: 16, color: c.fg, fontFamily: fonts.uiSemibold }} numberOfLines={2}>
                {trail.name}
              </Text>
              {/* No height of its own, so the row keeps its size. */}
              {opener.opening === trail.id ? (
                <View style={{ height: 0, justifyContent: 'center' }}>
                  <ContourLoader size="sm" color={c.fgMuted} />
                </View>
              ) : null}
            </View>
            <Text style={{ marginTop: 2, fontSize: 13, color: c.fgMuted, fontFamily: fonts.ui }} numberOfLines={2}>
              {before.join(' · ')}
              {hiked && before.length > 0 ? ' · ' : ''}
              {hiked ? <Text style={{ color: c.distance }}>{hiked}</Text> : null}
              {after.map((part, i) => (i > 0 || hiked || before.length > 0 ? ` · ${part}` : part)).join('')}
            </Text>
            {opener.failed === trail.id ? (
              <Text style={{ marginTop: 4, fontSize: 13, color: c.disliked, fontFamily: fonts.ui }}>Couldn’t open this trail. Try again.</Text>
            ) : null}
          </View>
        )}
      </Pressable>
      <SaveButton trailId={trail.id} name={trail.name} region={trail.region} style={{ marginRight: -8 }} />
    </View>
  );
}
