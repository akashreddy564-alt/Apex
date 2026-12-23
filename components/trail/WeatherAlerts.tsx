import { useQuery } from '@tanstack/react-query';
import { Linking, Pressable, Text, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { alertsPage, alertsUrl, parseAlerts, untilLabel, type WeatherAlert } from '@/lib/weatherAlerts';
import { withAlpha } from '@/theme/color';
import { fonts } from '@/theme/tokens';

interface Point {
  lat: number;
  lon: number;
}

const SHOWN = 3;

/** Official US alerts for the trailhead and the top. Says so when it couldn't check. */
export function WeatherAlerts({ points }: { points: Point[] }) {
  const c = useColors();
  const urls = [...new Set(points.map(alertsUrl))];
  const alerts = useQuery({
    queryKey: ['weatherAlerts', ...urls],
    staleTime: 10 * 60_000,
    retry: 1,
    queryFn: async (): Promise<WeatherAlert[] | 'elsewhere'> => {
      const answers = await Promise.all(urls.map((url) => fetch(url, { headers: { Accept: 'application/geo+json' } })));
      // Outside the area the US service covers, it refuses the point.
      if (answers.every((a) => a.status === 400 || a.status === 404)) return 'elsewhere';
      if (answers.some((a) => !a.ok)) throw new Error('alerts');
      return parseAlerts(await Promise.all(answers.map((a) => a.json())), Date.now());
    },
  });
  const line = (text: string) => <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>{text}</Text>;
  if (alerts.isError) return line('Couldn’t check for weather alerts. Look at weather.gov before you go.');
  if (!alerts.data || alerts.data === 'elsewhere') return null;
  if (alerts.data.length === 0) return line('No National Weather Service alerts here right now.');
  const more = alerts.data.length - SHOWN;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint="Opens the National Weather Service page"
      onPress={() => void Linking.openURL(alertsPage(points[points.length - 1])).catch(() => undefined)}
      style={({ pressed }) => ({ padding: 12, borderRadius: 14, gap: 6, backgroundColor: withAlpha(c.climb, 0.12), opacity: pressed ? 0.8 : 1 })}
    >
      {alerts.data.slice(0, SHOWN).map((alert) => (
        <View key={alert.id}>
          <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>{alert.event}</Text>
          {untilLabel(alert.until) ? <Text style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 13 }}>{untilLabel(alert.until)}</Text> : null}
        </View>
      ))}
      <Text style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 13 }}>
        {more > 0 ? `${more} more. ` : ''}Read it at the National Weather Service
      </Text>
    </Pressable>
  );
}
