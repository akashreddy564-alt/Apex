import { Text, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { useHikerStats } from '@/hooks/useHikerStats';
import { formatDistance, formatElevation } from '@/lib/format';
import { difficultyRating } from '@/lib/trailDifficulty';
import { difficultyRamp, fonts, numericStyle, palettes } from '@/theme/tokens';
import type { YourTrailStats } from '@/lib/yourTrailStats';

/** "4h 12m" or "48m": hours and minutes only, for a glance. */
function hoursMinutes(seconds: number): string {
  const total = Math.max(0, Math.round(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

/**
 * Length, climb, time and level in one row under the trail's name. Numbers come
 * from your own last hike here, else what Apex hikers typically did (5+ hikes),
 * never the catalog, whose figures are often guesses. Nothing to show: no row.
 */
export function TrailGlance({ trailId, yours }: { trailId: string; yours: YourTrailStats | null }) {
  const c = useColors();
  const hikers = useHikerStats(trailId).data ?? null;
  const own = yours?.distanceKm != null || yours?.elevationGainM != null;
  const distanceKm = own ? (yours?.distanceKm ?? null) : (hikers?.distanceKm ?? null);
  const gainM = own ? (yours?.elevationGainM ?? null) : (hikers?.gainM ?? null);
  const seconds = own ? (yours?.durationSeconds ?? null) : (hikers?.seconds ?? null);
  if (distanceKm == null && gainM == null) return null;

  const rating = difficultyRating(distanceKm, gainM);
  const ramp = difficultyRamp[c === palettes.dark ? 'dark' : 'light'];
  const source = own ? 'YOUR LAST HIKE' : `TYPICAL FOR ${hikers?.hikers ?? 0} APEX HIKERS`;
  const tiles: { label: string; value: string; color: string }[] = [];
  if (distanceKm != null) tiles.push({ label: 'Length', value: formatDistance(distanceKm), color: c.distance });
  if (gainM != null) tiles.push({ label: 'Climb', value: formatElevation(gainM), color: c.climb });
  if (seconds != null) tiles.push({ label: 'Time', value: hoursMinutes(seconds), color: c.fg });
  if (rating) tiles.push({ label: 'Level', value: rating.label, color: ramp[rating.level] });

  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>{source}</Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {tiles.map((tile) => (
          <View
            key={tile.label}
            accessible
            accessibilityRole="text"
            accessibilityLabel={`${tile.label}, ${tile.value}`}
            style={{
              flex: 1,
              minWidth: 0,
              paddingVertical: 10,
              paddingHorizontal: 10,
              borderRadius: 14,
              backgroundColor: c.surface,
              borderWidth: 1,
              borderColor: c.border,
              gap: 2,
            }}
          >
            <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 11 }}>{tile.label}</Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={{ ...numericStyle('semibold'), fontSize: 16, color: tile.color }}
            >
              {tile.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
