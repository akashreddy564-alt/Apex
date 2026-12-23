import { useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { PressScale } from '@/components/motion';
import { shareInvite } from '@/components/social/shareInvite';
import { useInviteToken } from '@/hooks/useInviteProgress';
import { useMyProfile } from '@/hooks/useProfile';
import type { FlyoverAccess } from '@/lib/invites';
import { projectPoints } from '@/lib/projectPath';
import { useTrailCache } from '@/stores/trailCache';
import { fonts } from '@/theme/tokens';

const INK = '#09090B';
const BONE = '#EDE6D6';
const WHITE = '#FAFAFA';
const SIZE = 240;

/**
 * Where the flyover would play, before it's unlocked: your own route, still
 * flat, and the invite that opens it. Also covers the moment before we know.
 */
export function FlyoverLocked({ logId, access, pending, onRetry }: {
  logId: string;
  access: Exclude<FlyoverAccess, 'open'>;
  /** Friends who joined and haven't recorded a hike yet. */
  pending: number;
  onRetry: () => void;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const path = useTrailCache((s) => s.logs.find((l) => l.id === logId)?.recorded_path ?? null);
  const { profile, session, loading } = useMyProfile();
  const token = useInviteToken();
  const route = useMemo(() => {
    const coords = path?.coordinates ?? [];
    return coords.length < 2 ? null : projectPoints(coords, SIZE, SIZE, 12);
  }, [path]);
  const end = route?.[route.length - 1];

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  // Signed out or no username yet: Add friends asks for that first, then has the link.
  const invite = () => (profile ? shareInvite(profile, token) : router.push('/add-friends'));

  const failed = access === 'failed';
  const title = failed ? 'Couldn’t check your invites' : 'Invite a friend to see your flyover';
  const body = failed
    ? 'Flyovers need a connection. Try again when you have signal.'
    : pending > 0
      ? `${pending === 1 ? 'A friend has' : `${pending} friends have`} joined. Flyovers unlock when ${pending === 1 ? 'they record their' : 'one of them records a'} first hike.`
      : 'Flyovers unlock when one friend joins with your link and records their first hike.';
  const action = failed ? 'Try again' : session || loading ? 'Invite a friend' : 'Sign in to invite';

  return (
    <View style={{ flex: 1, backgroundColor: INK, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 20, paddingHorizontal: 24 }}>
      <View style={{ alignItems: 'flex-end', marginRight: -8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={leave} hitSlop={8}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(250,250,250,0.1)', alignItems: 'center', justifyContent: 'center' }}>
            <X size={18} color={WHITE} strokeWidth={2} />
          </View>
        </Pressable>
      </View>

      {access === 'checking' ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={BONE} accessibilityLabel="Loading your flyover" />
        </View>
      ) : (
        <>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            {route && end ? (
              <Svg width={SIZE} height={SIZE} accessible={false}>
                <Path d={route.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('')} stroke={BONE} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <Circle cx={end.x} cy={end.y} r={6} fill={BONE} />
              </Svg>
            ) : null}
          </View>
          <Text accessibilityRole="header" style={{ color: WHITE, fontFamily: fonts.displayExtraBold, fontSize: 32, lineHeight: 36 }}>
            {title}
          </Text>
          <Text style={{ color: BONE, opacity: 0.8, fontFamily: fonts.ui, fontSize: 16, lineHeight: 23, marginTop: 10 }}>{body}</Text>
          <PressScale
            accessibilityRole="button"
            accessibilityLabel={action}
            onPress={failed ? onRetry : invite}
            style={{ height: 54, borderRadius: 18, marginTop: 24, backgroundColor: BONE, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={{ color: INK, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{action}</Text>
          </PressScale>
          {failed ? null : (
            <Pressable accessibilityRole="button" accessibilityLabel="See all invite rewards" onPress={() => router.push('/add-friends')}>
              <View style={{ height: 48, marginTop: 4, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: BONE, fontFamily: fonts.uiMedium, fontSize: 15 }}>See all invite rewards</Text>
              </View>
            </Pressable>
          )}
        </>
      )}
    </View>
  );
}
