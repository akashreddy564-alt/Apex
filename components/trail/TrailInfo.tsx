import { useQuery } from '@tanstack/react-query';
import { Navigation, Sunset } from 'lucide-react-native';
import { Linking, Platform, Pressable, Text, View } from 'react-native';

import { SHAPE_LABEL } from '@/components/trail/TrailHero';
import { useColors } from '@/hooks/useColors';
import { formatDistance, formatDuration, formatElevation } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import {
  clockLabel,
  dayLabel,
  daylightLabel,
  directionsUrl,
  latestStart,
  parseTrailForecast,
  skyLabel,
  trailForecastUrl,
  trailheadPoint,
  type TrailDay,
} from '@/lib/trailInfo';
import { cardStyle, fonts, numericStyle } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

interface HikerStats {
  hikers: number;
  distanceKm: number | null;
  gainM: number | null;
  seconds: number | null;
}

/** Other Apex hikers' typical numbers here; nothing until 5+ have hiked it (046). */
function useHikerStats(trailId: string) {
  return useQuery({
    queryKey: ['trailHikerStats', trailId],
    enabled: supabase !== null,
    staleTime: 30 * 60_000,
    queryFn: async (): Promise<HikerStats | null> => {
      const { data, error } = await supabase!.rpc('trail_hiker_stats', { trail: trailId });
      // Before 046 the function doesn't exist: the row just doesn't show.
      if (error) return null;
      const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;
      if (!row) return null;
      const num = (value: unknown) => (value == null ? null : Number.isFinite(Number(value)) ? Number(value) : null);
      return { hikers: Number(row.hikers) || 0, distanceKm: num(row.distance_km), gainM: num(row.elevation_gain_m), seconds: num(row.duration_seconds) };
    },
  });
}

function useTrailForecast(url: string | null) {
  return useQuery({
    queryKey: ['trailForecast', url],
    enabled: url !== null,
    staleTime: 60 * 60_000,
    retry: 1,
    queryFn: async (): Promise<TrailDay[]> => {
      const response = await fetch(url!);
      if (!response.ok) throw new Error(`forecast ${response.status}`);
      return parseTrailForecast(await response.json());
    },
  });
}

function Label({ children }: { children: string }) {
  const c = useColors();
  return <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>{children}</Text>;
}

/**
 * Trail info, AllTrails-style, from things that are true for every trail:
 * route type, directions to the trailhead, what Apex hikers typically did
 * here, daylight and the next three days of weather at the trailhead.
 * Catalog distance and climb stay out on purpose: they're often wrong.
 */
export function TrailInfo({ trail }: { trail: Trail }) {
  const c = useColors();
  const point = trailheadPoint(trail);
  const stats = useHikerStats(trail.id).data ?? null;
  const forecast = useTrailForecast(point ? trailForecastUrl(point) : null);
  const days = forecast.data ?? [];
  const today = days[0] ?? null;

  const typical = stats
    ? [
        stats.distanceKm != null ? formatDistance(stats.distanceKm) : null,
        stats.gainM != null ? formatElevation(stats.gainM) : null,
        stats.seconds != null ? formatDuration(stats.seconds) : null,
      ].filter((part): part is string => part !== null)
    : [];
  const startBy = today ? latestStart(today, stats?.seconds ?? null) : null;
  const daylight = today ? daylightLabel(today) : null;

  if (!point && !trail.shape && typical.length === 0) return null;

  return (
    <View style={[cardStyle(c), { marginTop: 12, gap: 14 }]} accessibilityLabel="Trail info">
      <Label>TRAIL INFO</Label>

      {trail.shape || point ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>Route</Text>
            <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16, marginTop: 2 }}>
              {trail.shape ? SHAPE_LABEL[trail.shape] : 'Trailhead'}
            </Text>
          </View>
          {point ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Directions to the trailhead"
              onPress={() => void Linking.openURL(directionsUrl(point, Platform.OS)).catch(() => undefined)}
              hitSlop={6}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 14,
                height: 40,
                borderRadius: 999,
                backgroundColor: c.accent,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Navigation size={15} strokeWidth={2} color={c.onAccent} />
              <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 14 }}>Directions</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {stats && typical.length > 0 ? (
        <View accessible accessibilityLabel={`Apex hikers typically: ${typical.join(', ')}, from ${stats.hikers} hikers`}>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>Apex hikers typically</Text>
          <Text style={{ color: c.fg, fontSize: 16, marginTop: 2, ...numericStyle('semibold') }}>{typical.join(' · ')}</Text>
          <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 12, marginTop: 2 }}>From {stats.hikers} hikers’ own hikes</Text>
        </View>
      ) : null}

      {today?.sunset ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Sunset size={18} strokeWidth={1.8} color={c.climb} style={{ marginTop: 2 }} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.fg, fontFamily: fonts.uiMedium, fontSize: 15 }}>
              Sunset {clockLabel(today.sunset)}
              {daylight ? <Text style={{ color: c.fgMuted, fontFamily: fonts.ui }}> · {daylight}</Text> : null}
            </Text>
            {startBy ? (
              <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>
                Start by {clockLabel(startBy)} to finish before dark at the usual pace
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {days.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {days.map((day, i) => (
            <View
              key={day.date}
              accessible
              accessibilityLabel={`${dayLabel(i, day.date)}: ${skyLabel(day.code)}, high ${Math.round(day.highF)}, low ${Math.round(day.lowF)}, ${Math.round(day.precipPct)} percent chance of rain`}
              style={{ flex: 1, padding: 10, borderRadius: 14, backgroundColor: c.bg }}
            >
              <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 12 }}>{dayLabel(i, day.date)}</Text>
              <Text style={{ color: c.fg, fontSize: 18, marginTop: 4, ...numericStyle('semibold') }}>
                {Math.round(day.highF)}°<Text style={{ color: c.fgMuted, fontSize: 14 }}> {Math.round(day.lowF)}°</Text>
              </Text>
              <Text numberOfLines={1} style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 12, marginTop: 2 }}>
                {skyLabel(day.code)}
              </Text>
              <Text style={{ color: day.precipPct >= 40 ? c.distance : c.fgFaint, fontFamily: fonts.ui, fontSize: 12 }}>
                {Math.round(day.precipPct)}% rain
              </Text>
            </View>
          ))}
        </View>
      ) : forecast.isError ? (
        <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 13 }}>Weather isn’t available right now.</Text>
      ) : null}

      {days.length > 0 ? (
        <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 11 }}>Weather at the trailhead · Open-Meteo</Text>
      ) : null}
    </View>
  );
}
