import { useRouter } from 'expo-router';
import { ChevronRight, Lock } from 'lucide-react-native';
import { useMemo } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Skeleton } from '@/components/motion';
import { PrimaryButton } from '@/components/social/Buttons';
import { useColors } from '@/hooks/useColors';
import { useToday } from '@/hooks/useDaily';
import { useInviteProgress } from '@/hooks/useInviteProgress';
import { dayLabel, switchbackNumber } from '@/lib/daily/date';
import { archiveDays, isUnlocked, REWARDS } from '@/lib/invites';
import { cardStyle, fonts, tabletColumn } from '@/theme/tokens';

const NEED = REWARDS.find((r) => r.id === 'archive')!.friends;

/**
 * Past Trail Words grids. An invite reward: five friends who joined with
 * your link and recorded a hike. Before that, it says how close you are.
 */
export default function TrailWordsArchiveScreen() {
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { progress, loading } = useInviteProgress();
  const open = isUnlocked('archive', progress.counted);
  const days = useMemo(() => (open ? archiveDays(today) : []), [open, today]);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 16 }}>
        <Skeleton shape="row" count={6} />
      </View>
    );
  }

  if (!open) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, padding: 16 }}>
        <View style={[tabletColumn, cardStyle(c), { padding: 20, alignItems: 'flex-start' }]}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}>
            <Lock size={18} strokeWidth={2} color={c.fg} />
          </View>
          <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.display, fontSize: 22, marginTop: 14 }}>
            Play any past day
          </Text>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, marginTop: 6 }}>
            The archive opens when {NEED} friends join Apex with your link and record a hike. {progress.counted} of {NEED} so far.
          </Text>
          <View style={{ alignSelf: 'stretch', marginTop: 18 }}>
            <PrimaryButton tone="ink" label="Invite friends" onPress={() => router.push('/add-friends')} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={[tabletColumn, { paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 32 }]}
      data={days}
      keyExtractor={(d) => d}
      ListHeaderComponent={
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, marginBottom: 8 }}>
          Past grids don’t touch your streak.
        </Text>
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Switchback number ${switchbackNumber(item)}, ${dayLabel(item)}`}
          onPress={() => router.push({ pathname: '/trailwords', params: { date: item } })}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: 56,
            borderBottomWidth: 1,
            borderBottomColor: c.raised,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 13, width: 56 }}>#{switchbackNumber(item)}</Text>
          <Text style={{ flex: 1, color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{dayLabel(item)}</Text>
          <ChevronRight size={18} strokeWidth={1.8} color={c.fgFaint} />
        </Pressable>
      )}
    />
  );
}
