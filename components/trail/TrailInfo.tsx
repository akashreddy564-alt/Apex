import { useQuery } from '@tanstack/react-query';

import { useHikerStats } from '@/hooks/useHikerStats';
import { Navigation, Sunset } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { PressScale } from '@/components/motion';
import { DirectionsPanel } from '@/components/trail/DirectionsPanel';
import { TopWeather } from '@/components/trail/TopWeather';
import { WeatherAlerts } from '@/components/trail/WeatherAlerts';
import { useColors } from '@/hooks/useColors';
import { formatDistance, formatDuration, formatElevation } from '@/lib/format';
import { topPoint } from '@/lib/topWeather';
import {
  clockLabel,
  dayLabel,
  daylightLabel,
  latestStart,
  parseTrailForecast,
  skyLabel,
  trailForecastUrl,
  trailheadPoint,
  type TrailDay,
} from '@/lib/trailInfo';
import { isParkNetwork } from '@/lib/trailPlan';
import { cardStyle, fonts, numericStyle } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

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
 * Planning the day: directions to the trailhead, what Apex hikers typically
 * did here, daylight, the latest start and three days of weather there.
 * `seconds` is the walking time for the whole hike, back included, for the
 * latest start when hikers haven't recorded enough of their own.
 */
export function TrailInfo({
  trail,
  seconds = null,
  showTypical = true,
}: {
  trail: Trail;
  seconds?: number | null;
  /** False when the hikers' numbers already lead the page. */
  showTypical?: boolean;
}) {
  const c = useColors();
  const point = trailheadPoint(trail);
  const [routing, setRouting] = useState(false);
  const stats = useHikerStats(trail.id).data ?? null;
  const forecast = useTrailForecast(point ? trailForecastUrl(point) : null);
  const days = forecast.data ?? [];
  const today = days[0] ?? null;
  // One path of a park isn't the walk you'll do, so its high point would mislead.
  const top = isParkNetwork(trail) ? null : topPoint(trail);

  const typical = stats && showTypical
    ? [
        stats.distanceKm != null ? formatDistance(stats.distanceKm) : null,
        stats.gainM != null ? formatElevation(stats.gainM) : null,
        stats.seconds != null ? formatDuration(stats.seconds) : null,
      ].filter((part): part is string => part !== null)
    : [];
  const needed = stats?.seconds ?? seconds;
  const startBy = today ? latestStart(today, needed) : null;
  const daylight = today ? daylightLabel(today) : null;

  if (!point && typical.length === 0) return null;

  return (
    <View style={[cardStyle(c), { marginTop: 12, gap: 14 }]} accessibilityLabel="Trail info">
      <Label>PLAN YOUR DAY</Label>

      {point ? <WeatherAlerts points={top ? [point, top] : [point]} /> : null}

      {point ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>Getting there</Text>
            <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16, marginTop: 2 }}>
              Trailhead
            </Text>
          </View>
            <PressScale
              accessibilityRole="button"
              accessibilityLabel="Directions to the trailhead"
              onPress={() => setRouting(true)}
              hitSlop={6}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 14,
                height: 40,
                borderRadius: 999,
                backgroundColor: c.accent,
              }}
            >
              <Navigation size={15} strokeWidth={2} color={c.onAccent} />
              <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 14 }}>Directions</Text>
            </PressScale>
            <DirectionsPanel trail={trail} point={point} open={routing} onClose={() => setRouting(false)} />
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
                Start by {clockLabel(startBy)} to finish before dark, with no breaks
              </Text>
            ) : needed && daylight ? (
              <Text style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 13, marginTop: 2 }}>
                This hike takes longer than today’s daylight. Bring a headlamp.
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}

      {days.length > 0 && top ? (
        <Text style={{ marginBottom: -6, color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>At the trailhead</Text>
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

      {top ? <TopWeather top={top} /> : null}

      {days.length > 0 ? (
        <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 11 }}>
          {top ? 'Weather by Open-Meteo. Wind at the top is the strongest forecast near that height.' : 'Weather at the trailhead · Open-Meteo'}
        </Text>
      ) : null}
    </View>
  );
}
