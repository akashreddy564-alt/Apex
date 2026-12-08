import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { PressScale } from '@/components/motion';
import { Avatar } from '@/components/social/Avatar';
import { useColors } from '@/hooks/useColors';
import { useTrailWordsToday } from '@/hooks/useTrailWordsToday';
import { switchbackNumber } from '@/lib/daily/date';
import { formatTime } from '@/lib/trailwords/puzzle';
import { cardStyle, fonts, numericStyle } from '@/theme/tokens';

const SHOWN = 5;

/**
 * In the feed: today's Trail Words times that you and friends shared, fastest
 * first, like a group chat of Wordle scores. Hidden until someone shares.
 */
export function TrailWordsTimesCard() {
  const c = useColors();
  const router = useRouter();
  const { day, results } = useTrailWordsToday();
  if (results.length === 0) return null;
  const shown = results.slice(0, SHOWN);
  const more = results.length - shown.length;

  return (
    <PressScale
      to={0.985}
      accessibilityRole="button"
      accessibilityLabel={`Switchback number ${switchbackNumber(day)}: ${results.length} shared times. Open the game.`}
      onPress={() => router.push('/trailwords')}
      style={{ ...cardStyle(c), marginHorizontal: 16, marginTop: 12 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ flex: 1, color: c.climb, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.4 }}>
          SWITCHBACK #{switchbackNumber(day)} · TODAY’S TIMES
        </Text>
        <ChevronRight size={16} color={c.fgMuted} />
      </View>
      {shown.map((row, i) => (
        <View key={row.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: i === 0 ? 12 : 8 }}>
          <Text style={{ width: 18, color: i === 0 ? c.climb : c.fgFaint, fontSize: 14, ...numericStyle('semibold') }}>{i + 1}</Text>
          <Avatar name={row.displayName} path={row.avatarPath} size={28} />
          <Text numberOfLines={1} style={{ flex: 1, color: c.fg, fontFamily: row.isMe ? fonts.uiSemibold : fonts.uiMedium, fontSize: 15 }}>
            {row.isMe ? 'You' : row.displayName}
          </Text>
          <Text style={{ color: i === 0 ? c.climb : c.fg2, fontSize: 15, ...numericStyle('semibold') }}>{formatTime(row.seconds ?? 0)}</Text>
        </View>
      ))}
      {more > 0 ? (
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 10 }}>and {more} more</Text>
      ) : null}
    </PressScale>
  );
}
