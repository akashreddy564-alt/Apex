import { Text, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { useTrailSights } from '@/hooks/useTrailSights';
import { formatDistance } from '@/lib/format';
import { cardStyle, fonts, numericStyle } from '@/theme/tokens';

const KIND = { summit: 'Summit', waterfall: 'Waterfall', lake: 'Lake' } as const;

/** What you'll pass, in walking order. Nothing named nearby: no card. */
export function TrailSights({
  trailId,
  enabled,
  loop,
  fromLowEnd,
  scale = 1,
}: {
  trailId: string;
  enabled: boolean;
  loop: boolean;
  /** Mapped lines start at their lower end, which isn't always where hikers do. */
  fromLowEnd: boolean;
  /** Metres walked per metre of mapped line, so these miles match the rest of the page. */
  scale?: number;
}) {
  const c = useColors();
  const sights = useTrailSights(trailId, enabled).data ?? [];
  if (sights.length === 0) return null;
  return (
    <View style={[cardStyle(c), { gap: 10 }]}>
      <View>
        <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 17 }}>What you’ll pass</Text>
        {loop ? null : (
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>
            {fromLowEnd ? 'Miles from the lower end' : 'Miles from the start'}
          </Text>
        )}
      </View>
      {sights.map((sight) => (
        <View key={sight.kind + sight.name} accessible style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.fg, fontFamily: fonts.uiMedium, fontSize: 15 }}>{sight.name}</Text>
            <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 1 }}>{KIND[sight.kind]}</Text>
          </View>
          {/* A loop can be walked either way round, so a mile mark would mislead. */}
          {loop ? null : (
            <Text style={{ ...numericStyle('medium'), color: c.distance, fontSize: 14 }}>{formatDistance((sight.atM * scale) / 1000)}</Text>
          )}
        </View>
      ))}
    </View>
  );
}
