import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { challengeTone } from '@/components/home/ChallengesCard';
import { useColors } from '@/hooks/useColors';
import { useMyChallenges } from '@/hooks/useChallenges';
import { usePerson } from '@/hooks/useFriends';
import { useInviteProgress } from '@/hooks/useInviteProgress';
import type { ChallengeMetric } from '@/lib/challenges';
import { monthChallenges } from '@/lib/challenges';
import { trophyCase, trophyLabel, type Trophy } from '@/lib/trophies';
import { useTrailCache } from '@/stores/trailCache';
import { withAlpha } from '@/theme/color';
import { cardStyle, fonts } from '@/theme/tokens';

const GOLD = '#D6A646';
const GOLD_DARK = '#A97A22';

/** The emblem in the middle of a medal: a peak for climb, a winding trail for distance, a summit flag for hikes. */
function Emblem({ metric, color }: { metric: ChallengeMetric; color: string }) {
  if (metric === 'climb') return <Path d="M22 44 L34 26 L40 34 L46 28 L58 44Z M34 26 L30 32 L34 31 L37 33Z" fill={color} />;
  if (metric === 'distance')
    return <Path d="M26 44 C26 36 40 40 40 32 C40 24 54 28 54 20" stroke={color} strokeWidth={4} strokeLinecap="round" strokeDasharray="1 6" fill="none" />;
  return (
    <>
      <Path d="M32 46 L32 20" stroke={color} strokeWidth={3} strokeLinecap="round" />
      <Path d="M33 21 L50 26 L33 32Z" fill={color} />
      <Path d="M24 46 L48 46" stroke={color} strokeWidth={3} strokeLinecap="round" />
    </>
  );
}

/** One medal on a ribbon. Locked ones are an outline with a ring showing how close you are. */
export function Medal({ metric, earned, fraction = 0, size = 72 }: { metric: ChallengeMetric; earned: boolean; fraction?: number; size?: number }) {
  const c = useColors();
  const tone = challengeTone(c, metric);
  return (
    <Svg width={size} height={size * 1.2} viewBox="0 0 80 96">
      {/* Ribbon tails */}
      <Path d="M28 58 L20 92 L30 86 L36 94 L40 62Z" fill={earned ? tone : withAlpha(tone, 0.3)} />
      <Path d="M52 58 L60 92 L50 86 L44 94 L40 62Z" fill={withAlpha(tone, earned ? 0.75 : 0.22)} />
      {/* The real medal; locked ones are the same medal, dimmed, with your progress ringed around it. */}
      <G opacity={earned ? 1 : 0.32}>
        <Circle cx={40} cy={34} r={31} fill={GOLD_DARK} />
        <Circle cx={40} cy={34} r={28} fill={GOLD} />
        <Circle cx={40} cy={34} r={22} fill={tone} />
        <Emblem metric={metric} color="#FFFFFF" />
      </G>
      {earned ? null : (
        <Circle
          cx={40}
          cy={34}
          r={33}
          stroke={tone}
          strokeWidth={3.5}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${2 * Math.PI * 33 * Math.max(0.02, fraction)} ${2 * Math.PI * 33}`}
          transform="rotate(-90 40 34)"
        />
      )}
    </Svg>
  );
}

/** Two peaks side by side on the medal: you and the friend who brought you. */
function BuddyMedal({ size = 72 }: { size?: number }) {
  const c = useColors();
  return (
    <Svg width={size} height={size * 1.2} viewBox="0 0 80 96">
      <Path d="M28 58 L20 92 L30 86 L36 94 L40 62Z" fill={c.streak} />
      <Path d="M52 58 L60 92 L50 86 L44 94 L40 62Z" fill={withAlpha(c.streak, 0.75)} />
      <Circle cx={40} cy={34} r={31} fill={GOLD_DARK} />
      <Circle cx={40} cy={34} r={28} fill={GOLD} />
      <Circle cx={40} cy={34} r={22} fill={c.streak} />
      <Path d="M20 45 L31 27 L42 45Z" fill="#FFFFFF" />
      <Path d="M36 45 L48 24 L60 45Z" fill="#FFFFFF" opacity={0.8} />
      <Path d="M28 31 L31 27 L34 31Z M45 29 L48 24 L51 29Z" fill={c.streak} opacity={0.35} />
    </Svg>
  );
}

/** You joined through a friend's invite (migration 039): a badge for good, linking to them. */
function TrailBuddyTile({ inviterId }: { inviterId: string }) {
  const c = useColors();
  const router = useRouter();
  const { person } = usePerson(inviterId);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={person ? `Trail buddy. You joined with ${person.display_name}'s invite.` : 'Trail buddy badge'}
      onPress={() => router.push({ pathname: '/friend/[id]', params: { id: inviterId } })}
      style={({ pressed }) => ({ width: 92, alignItems: 'center', opacity: pressed ? 0.8 : 1 })}
    >
      <BuddyMedal />
      <Text style={{ marginTop: 6, color: c.fg, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1 }}>TRAIL BUDDY</Text>
      <Text numberOfLines={2} style={{ marginTop: 2, color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 11, textAlign: 'center' }}>
        {person ? `with @${person.username}` : 'Joined by invite'}
      </Text>
    </Pressable>
  );
}

function TrophyTile({ trophy, theirs = false }: { trophy: Trophy; theirs?: boolean }) {
  const c = useColors();
  const router = useRouter();
  const { challenge, earned, fraction } = trophy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={earned ? `${challenge.title}. Trophy earned.` : theirs ? `${challenge.title}. Not won yet.` : `${challenge.title}. Locked, ${Math.round(fraction * 100)} percent there.`}
      onPress={() => router.push({ pathname: '/challenge/[key]', params: { key: challenge.key } })}
      style={({ pressed }) => ({ width: 92, alignItems: 'center', opacity: pressed ? 0.8 : 1 })}
    >
      <Medal metric={challenge.metric} earned={earned} fraction={fraction} />
      <Text style={{ marginTop: 6, color: earned ? c.fg : c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1 }}>{trophyLabel(challenge)}</Text>
      <Text numberOfLines={2} style={{ marginTop: 2, color: earned ? c.fg2 : c.fgFaint, fontFamily: fonts.uiMedium, fontSize: 11, textAlign: 'center' }}>
        {challenge.metric === 'climb' ? '10,000 ft' : challenge.metric === 'distance' ? '50 miles' : '8 hikes'}
      </Text>
    </Pressable>
  );
}

/** Profile's trophy case: medals from finished challenges, then this month's still to win. */
export function TrophyShowcase() {
  const c = useColors();
  const logs = useTrailCache((s) => s.logs);
  const { joined } = useMyChallenges();
  const trophies = useMemo(() => trophyCase(joined, logs), [joined, logs]);
  const won = trophies.filter((t) => t.earned).length;
  const { progress } = useInviteProgress();
  return (
    <View style={[cardStyle(c), { marginHorizontal: 16, marginTop: 14, paddingHorizontal: 0 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 16 }}>
        <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 18 }}>Trophy case</Text>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 13 }}>{won === 0 ? 'Finish a challenge to win one' : `${won} won`}</Text>
      </View>
      <ScrollView horizontal scrollsToTop={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 12, gap: 4 }}>
        {progress.invitedBy ? <TrailBuddyTile inviterId={progress.invitedBy} /> : null}
        {trophies.map((t) => (
          <TrophyTile key={t.challenge.key} trophy={t} />
        ))}
      </ScrollView>
    </View>
  );
}

/**
 * Someone else's trophy case: the same shelf as yours, with this month's
 * medals still to win. Their own wins stay on their phone for now, so this
 * names the month's challenges rather than claiming they've won none.
 */
export function PersonTrophyCase({ firstName }: { firstName: string }) {
  const c = useColors();
  const trophies = useMemo(() => monthChallenges().map((challenge) => ({ challenge, earned: false, fraction: 0 })), []);
  return (
    <View style={[cardStyle(c), { marginHorizontal: 16, marginTop: 14, paddingHorizontal: 0 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 16 }}>
        <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 18 }}>Trophy case</Text>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 13 }}>{`Up for grabs this month`}</Text>
      </View>
      <ScrollView horizontal scrollsToTop={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 12, gap: 4 }}>
        {trophies.map((t) => (
          <TrophyTile key={t.challenge.key} trophy={t} theirs />
        ))}
      </ScrollView>
      <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 12, paddingHorizontal: 16, marginTop: 10 }}>
        Join a challenge with {firstName} and race for the same medal.
      </Text>
    </View>
  );
}
