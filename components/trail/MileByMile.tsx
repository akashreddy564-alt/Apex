import { Text, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { hardestStretch, mileByMile, mileLabel } from '@/lib/mileByMile';
import { withAlpha } from '@/theme/color';
import { cardStyle, fonts, numericStyle } from '@/theme/tokens';
import type { ElevationSample } from '@/types/trail';

const feet = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** Climb for each mile, the hardest one darkest. Descending miles are gray. */
export function MileByMile({ profile, fromLowEnd }: { profile: readonly ElevationSample[]; fromLowEnd: boolean }) {
  const c = useColors();
  const rows = mileByMile(profile);
  if (rows.length < 2) return null;
  const hardest = hardestStretch(rows);
  const most = Math.max(1, ...rows.map((r) => Math.max(r.gainFt, r.lossFt)));
  const size = Math.round(rows[0].lengthMi);
  return (
    <View style={[cardStyle(c), { gap: 12 }]}>
      <View>
        <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 17 }}>
          {size === 1 ? 'Mile by mile' : `Every ${size} miles`}
        </Text>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>
          {fromLowEnd ? 'One way, from the lower end' : 'From the start'}. Height is where each stretch ends.
        </Text>
      </View>
      <View style={{ gap: 7 }}>
        {rows.map((row) => {
          const down = row.lossFt > row.gainFt;
          const amount = down ? row.lossFt : row.gainFt;
          const top = row === hardest;
          return (
            <View
              key={row.toMi}
              accessible
              accessibilityLabel={`To mile ${mileLabel(row.toMi)}: ${down ? 'down' : 'up'} ${feet(amount)} feet, ending at ${feet(row.endFt)} feet${top ? ', the hardest' : ''}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
            >
              <Text style={{ width: 34, color: c.fgMuted, fontSize: 13, ...numericStyle('medium') }}>{mileLabel(row.toMi)}</Text>
              <View style={{ flex: 1, height: 12 }}>
                <View
                  style={{
                    width: `${Math.max(1.5, (amount / most) * 100)}%`,
                    height: 12,
                    borderRadius: 4,
                    backgroundColor: down ? withAlpha(c.fg, 0.16) : top ? c.climb : withAlpha(c.climb, 0.4),
                  }}
                />
              </View>
              <Text style={{ width: 76, textAlign: 'right', color: top ? c.climb : c.fg, fontSize: 14, ...numericStyle(top ? 'semibold' : 'medium') }}>
                {down ? '↓' : '↑'} {feet(amount)} ft
              </Text>
              <Text style={{ width: 62, textAlign: 'right', color: c.fgMuted, fontSize: 13, ...numericStyle('medium') }}>{feet(row.endFt)}</Text>
            </View>
          );
        })}
      </View>
      {hardest ? (
        <Text style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 14 }}>
          {size === 1
            ? `Mile ${mileLabel(hardest.toMi)} is the hardest: ${feet(hardest.gainFt)} ft of climb.`
            : `The ${size} miles to mile ${mileLabel(hardest.toMi)} are the hardest: ${feet(hardest.gainFt)} ft of climb.`}
        </Text>
      ) : null}
    </View>
  );
}
