import { SlidersHorizontal } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { haptics, PressScale } from '@/components/motion';
import { ChipRow, SearchChip } from '@/components/search/SearchChip';
import { useColors } from '@/hooks/useColors';
import { DISTANCES, isFiltered, NO_WANTS, type BoardWants } from '@/lib/boardFilter';
import { effort, EFFORTS } from '@/lib/clubs/club';
import { fonts } from '@/theme/tokens';

const LEVELS = [...EFFORTS.map((label, i) => ({ id: String(i), label: label as string })), { id: 'none', label: 'Not rated' }];

const said = (w: BoardWants) =>
  [w.level === null ? null : w.level === 'none' ? 'Not rated' : effort(Number(w.level)), w.band === null ? null : DISTANCES[w.band]?.label].filter(Boolean).join(', ');

/** Effort and distance for a ranked list, folded away until asked for. */
export function BoardFilters({ wants, onChange }: { wants: BoardWants; onChange: (wants: BoardWants) => void }) {
  const c = useColors();
  const some = isFiltered(wants);
  const [open, setOpen] = useState(some);
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <PressScale
          to={0.97}
          haptic={false}
          accessibilityRole="button"
          accessibilityLabel={some ? `Filter, ${said(wants)}` : 'Filter by effort and distance'}
          accessibilityState={{ expanded: open }}
          onPress={() => {
            haptics.select();
            setOpen(!open);
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, flexShrink: 1 }}
        >
          <SlidersHorizontal size={16} strokeWidth={1.8} color={c.fg} />
          <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 14, flexShrink: 1 }}>{some ? said(wants) : 'Effort and distance'}</Text>
        </PressScale>
        {some ? (
          <PressScale accessibilityRole="button" accessibilityLabel="Clear the filter" onPress={() => onChange(NO_WANTS)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: c.accent, fontFamily: fonts.uiSemibold, fontSize: 14 }}>Clear</Text>
          </PressScale>
        ) : null}
      </View>
      {open ? (
        <View style={{ marginTop: -8, marginBottom: 8 }}>
          <ChipRow>
            {LEVELS.map((l) => (
              <SearchChip key={l.id} label={l.label} on={wants.level === l.id} onPress={() => onChange({ ...wants, level: wants.level === l.id ? null : l.id })} />
            ))}
          </ChipRow>
          <ChipRow>
            {DISTANCES.map((d, i) => (
              <SearchChip key={d.label} label={d.label} on={wants.band === i} onPress={() => onChange({ ...wants, band: wants.band === i ? null : i })} />
            ))}
          </ChipRow>
        </View>
      ) : null}
    </View>
  );
}
