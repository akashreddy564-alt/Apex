import { useQuery } from '@tanstack/react-query';
import { Text, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { formatElevation } from '@/lib/format';
import { degrees, parseTopForecast, snowLabel, topForecastUrl, type TopDay, type TopPoint } from '@/lib/topWeather';
import { dayLabel } from '@/lib/trailInfo';
import { fonts, numericStyle } from '@/theme/tokens';

/** Where wind starts to push you around on exposed ground, and where cold bites skin fast. */
const WINDY_MPH = 35;
const BITTER_F = 0;

/** Three days at the trail's highest point, under the trailhead's three. */
export function TopWeather({ top }: { top: TopPoint }) {
  const c = useColors();
  const url = topForecastUrl(top);
  const forecast = useQuery({
    queryKey: ['topForecast', url],
    staleTime: 60 * 60_000,
    retry: 1,
    queryFn: async (): Promise<TopDay[]> => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`forecast ${response.status}`);
      return parseTopForecast(await response.json());
    },
  });
  const days = forecast.data ?? [];
  const title = (
    <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>
      At the top <Text style={{ color: c.climb, ...numericStyle('semibold') }}>{formatElevation(top.elevationM)}</Text>
    </Text>
  );
  if (days.length === 0) {
    return forecast.isError ? (
      <View style={{ gap: 4 }}>
        {title}
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>
          Couldn’t get the forecast up there. Expect it to be colder and windier than the trailhead.
        </Text>
      </View>
    ) : null;
  }
  return (
    <View style={{ gap: 8 }}>
      {title}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {days.map((day, i) => {
          const snow = snowLabel(day.snowIn);
          const windy = day.windMph !== null && day.windMph >= WINDY_MPH;
          const bitter = day.feelsLowF !== null && day.feelsLowF <= BITTER_F;
          const wind = day.windMph === null ? null : Math.round(day.windMph);
          return (
            <View
              key={day.date}
              accessible
              accessibilityLabel={[
                `${dayLabel(i, day.date)} at the top: high ${Math.round(day.highF)}, low ${Math.round(day.lowF)}`,
                day.feelsLowF !== null ? `feels like ${Math.round(day.feelsLowF)} at the coldest` : null,
                wind !== null ? `wind up to ${wind} miles per hour` : null,
                snow,
              ]
                .filter(Boolean)
                .join(', ')}
              style={{ flex: 1, padding: 10, borderRadius: 14, backgroundColor: c.bg }}
            >
              <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 12 }}>{dayLabel(i, day.date)}</Text>
              <Text style={{ color: c.fg, fontSize: 18, marginTop: 4, ...numericStyle('semibold') }}>
                {degrees(day.highF)}
                <Text style={{ color: c.fgMuted, fontSize: 14 }}> {degrees(day.lowF)}</Text>
              </Text>
              {day.feelsLowF !== null ? (
                <Text style={{ color: bitter ? c.climb : c.fg2, fontFamily: bitter ? fonts.uiSemibold : fonts.ui, fontSize: 12, marginTop: 2 }}>
                  Feels {degrees(day.feelsLowF)}
                </Text>
              ) : null}
              {wind !== null ? (
                <Text style={{ color: windy ? c.climb : c.fg2, fontFamily: windy ? fonts.uiSemibold : fonts.ui, fontSize: 12 }}>
                  {wind} mph wind
                </Text>
              ) : null}
              {snow ? <Text style={{ color: c.distance, fontFamily: fonts.ui, fontSize: 12 }}>{snow}</Text> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}
