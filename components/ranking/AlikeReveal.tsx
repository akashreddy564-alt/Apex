import { ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { PressScale } from '@/components/motion';
import { useAlike } from '@/hooks/useAlike';
import { useColors } from '@/hooks/useColors';
import { NO_WANTS, placeLine } from '@/lib/boardFilter';
import type { Bucket } from '@/lib/ranking';
import { fonts } from '@/theme/tokens';

/** Right after ranking: the same place, with its list opening underneath so the hike still gets saved and shared. */
export function AlikeReveal({ trailId, bucket, ordinal }: { trailId: string; bucket: Bucket; ordinal: number }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const alike = useAlike(trailId, { bucket, ordinal });
  if (!alike) return null;
  const line = placeLine(alike.place, alike.total, { ...NO_WANTS, level: String(alike.level) });
  return (
    <View style={{ marginTop: 14, borderRadius: 18, borderWidth: 1, borderColor: c.raised, backgroundColor: c.surface, paddingHorizontal: 16 }}>
      <PressScale
        to={0.98}
        accessibilityRole="button"
        accessibilityLabel={line}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 50 }}
      >
        <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15, flexShrink: 1 }}>{line}</Text>
        <ChevronDown size={18} strokeWidth={1.6} color={c.fgMuted} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </PressScale>
      {open
        ? alike.rows.map((row, i) => (
            <View key={row.trail.id} style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderColor: c.raised }}>
              <Text style={{ width: 28, color: c.fgMuted, fontFamily: fonts.uiSemibold, fontSize: 14, fontVariant: ['tabular-nums'] }}>{i + 1}</Text>
              <Text numberOfLines={1} style={{ flex: 1, color: row.trail.id === trailId ? c.fg : c.fg2, fontFamily: row.trail.id === trailId ? fonts.uiSemibold : fonts.ui, fontSize: 14 }}>{row.trail.name}</Text>
            </View>
          ))
        : null}
    </View>
  );
}
