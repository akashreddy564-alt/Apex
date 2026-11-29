import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ChevronRight, Flame, Mountain } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { PressScale } from '@/components/motion';
import { Avatar } from '@/components/social/Avatar';
import { HERO_PHOTOS } from '@/data/heroPhotos';
import { useColors } from '@/hooks/useColors';
import { useSummitDay, useTodaySummit } from '@/hooks/useSummit';
import { MAX_GUESSES, puzzleNumber } from '@/lib/summit';
import { cardStyle, fonts, numericStyle } from '@/theme/tokens';

/** Today's photo, blurred until you've played, as the row's thumbnail. */
function Thumb({ done }: { done: boolean }) {
  const c = useColors();
  const { answer } = useTodaySummit();
  return (
    <View style={{ width: 40, height: 40, borderRadius: 12, overflow: 'hidden', backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}>
      <Image source={HERO_PHOTOS[answer.id]} style={{ position: 'absolute', width: 40, height: 40 }} contentFit="cover" blurRadius={done ? 0 : 14} accessible={false} />
      {!done ? <Mountain size={18} strokeWidth={2} color="#F4F1EA" /> : null}
    </View>
  );
}

/**
 * Today's Summit on Home: the mystery photo as a wide, blurred banner with
 * the question over it, your guesses so far and your streak. Once played,
 * the mountain shows sharp with your score.
 */
export function SummitRow() {
  const c = useColors();
  const router = useRouter();
  const { today, state, guesses, streak, answer } = useTodaySummit();
  const { data } = useSummitDay(today);
  const done = state !== 'playing';
  const friends = (data ?? []).filter((r) => !r.isMe).length;
  const title = state === 'won' ? answer.name : state === 'lost' ? answer.name : 'Can you name this mountain?';
  const line =
    state === 'won'
      ? `Got it in ${guesses.length}`
      : state === 'lost'
        ? 'Missed today’s. New one tomorrow'
        : guesses.length > 0
          ? `${MAX_GUESSES - guesses.length} guesses left`
          : 'Six guesses. A new peak every day';
  return (
    <PressScale
      to={0.985}
      accessibilityRole="button"
      accessibilityLabel={`Summit number ${puzzleNumber(today)}. ${title}. ${line}. ${streak.current} day streak`}
      onPress={() => router.push('/summit')}
      style={{ marginHorizontal: 16, marginTop: 12, height: 168, borderRadius: 20, overflow: 'hidden', backgroundColor: c.raised }}
    >
      <Image
        source={HERO_PHOTOS[answer.id]}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, transform: [{ scale: done ? 1 : 1.9 }] }}
        contentFit="cover"
        blurRadius={done ? 0 : 9}
        transition={300}
        accessible={false}
      />
      {/* A dark wash so the type reads on any photo. */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(8,10,9,0.42)' }} />
      <View style={{ flex: 1, padding: 16, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: 'rgba(244,241,234,0.85)', fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.4 }}>
            SUMMIT · #{puzzleNumber(today)}
          </Text>
          {streak.current > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: 'rgba(0,0,0,0.35)' }}>
              <Flame size={12} color="#F2A65A" fill="#F2A65A" strokeWidth={1.6} />
              <Text style={{ color: '#F4F1EA', fontSize: 12, ...numericStyle('semibold') }}>{streak.current}</Text>
            </View>
          ) : null}
        </View>
        <View>
          <Text numberOfLines={2} style={{ color: '#F4F1EA', fontFamily: fonts.displayExtraBold, fontSize: 22, lineHeight: 26 }}>
            {title}
          </Text>
          <Text style={{ color: 'rgba(244,241,234,0.8)', fontFamily: fonts.ui, fontSize: 13, marginTop: 3 }}>
            {line}
            {friends > 0 ? ` · ${friends} ${friends === 1 ? 'friend' : 'friends'} played` : ''}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
            <View style={{ flex: 1, flexDirection: 'row', gap: 5 }}>
              {Array.from({ length: MAX_GUESSES }, (_, i) => {
                const g = guesses[i];
                const color = g == null ? 'rgba(244,241,234,0.3)' : g === answer.id ? '#6FCF8E' : '#F4F1EA';
                return <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />;
              })}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingLeft: 14, paddingRight: 10, minHeight: 34, backgroundColor: '#F4F1EA' }}>
              <Text style={{ color: '#151816', fontFamily: fonts.uiSemibold, fontSize: 14 }}>{done ? 'See result' : guesses.length > 0 ? 'Keep going' : 'Play'}</Text>
              <ChevronRight size={15} strokeWidth={2.2} color="#151816" />
            </View>
          </View>
        </View>
      </View>
    </PressScale>
  );
}

/** In the friends feed: today's shared Summit scores. Hidden until a friend shares. */
export function SummitFeedCard() {
  const c = useColors();
  const router = useRouter();
  const { today, state } = useTodaySummit();
  const { data } = useSummitDay(today);
  const others = (data ?? []).filter((r) => !r.isMe);
  if (others.length === 0) return null;
  const rows = (data ?? []).slice(0, 4);
  const score = (g: number) => `${g > MAX_GUESSES ? 'X' : g}/${MAX_GUESSES}`;
  return (
    <PressScale
      to={0.985}
      accessibilityRole="button"
      accessibilityLabel={`Summit today. ${rows.map((r) => `${r.isMe ? 'You' : r.displayName} ${score(r.guesses)}`).join(', ')}`}
      onPress={() => router.push('/summit')}
      style={[cardStyle(c), { marginHorizontal: 16, marginTop: 12 }]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Thumb done={state !== 'playing'} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>SUMMIT #{puzzleNumber(today)}</Text>
          <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15, marginTop: 2 }}>
            {others.length === 1 ? `${others[0]!.displayName.split(/\s+/)[0]} played today` : `${others.length} friends played today`}
          </Text>
        </View>
        <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 13 }}>{state === 'playing' ? 'Play' : 'View'}</Text>
      </View>
      <View style={{ marginTop: 10, gap: 8 }}>
        {rows.map((r) => (
          <View key={r.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar name={r.displayName} size={26} path={r.avatarPath} />
            <Text numberOfLines={1} style={{ flex: 1, color: r.isMe ? c.fg : c.fg2, fontFamily: r.isMe ? fonts.uiSemibold : fonts.ui, fontSize: 14 }}>
              {r.isMe ? 'You' : r.displayName}
            </Text>
            <Text style={{ color: c.fg, fontSize: 14, ...numericStyle('semibold') }}>{score(r.guesses)}</Text>
          </View>
        ))}
      </View>
    </PressScale>
  );
}
