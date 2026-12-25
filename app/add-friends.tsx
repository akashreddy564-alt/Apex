import { Check, Lock, Search as SearchIcon } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/social/Buttons';
import { PersonRow } from '@/components/social/PersonRow';
import { SuggestedHikers } from '@/components/social/PeopleYouMayKnow';
import { QrCode } from '@/components/social/QrCode';
import { FollowButton } from '@/components/social/FollowButton';
import { SignInGate } from '@/components/social/SignInGate';
import { shareInvite } from '@/components/social/shareInvite';
import { useAuth } from '@/hooks/useAuth';
import { useColors } from '@/hooks/useColors';
import { usePeopleSearch } from '@/hooks/useFriends';
import { useMyFollowing } from '@/hooks/useFollows';
import { useInviteProgress, useInviteToken, useResetInviteLink } from '@/hooks/useInviteProgress';
import { apiError } from '@/lib/apiError';
import { canClaimInviter, inviteUrl, isUnlocked, progressLine, REWARDS } from '@/lib/invites';
import type { Profile } from '@/lib/profile';
import { withAlpha } from '@/theme/color';
import { cardStyle, fonts } from '@/theme/tokens';

function Search() {
  const c = useColors();
  const [query, setQuery] = useState('');
  const { people, searching, error } = usePeopleSearch(query);
  const { ids: following } = useMyFollowing();
  const typed = query.trim().length > 0;

  return (
    <View>
      <View className="flex-row items-center rounded-xl border border-raised bg-surface px-3">
        <SearchIcon size={17} strokeWidth={2} color={c.fgFaint} />
        <TextInput
          value={query}
          maxLength={40}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="Search by name or username"
          placeholderTextColor={c.fgFaint}
          accessibilityLabel="Search by name or username"
          returnKeyType="search"
          className="flex-1 py-3 pl-2 text-fg"
          style={{ fontFamily: fonts.ui, fontSize: 16 }}
        />
      </View>
      {error ? (
        <Text style={{ color: c.disliked, fontFamily: fonts.ui, fontSize: 13, marginTop: 10 }}>{error}</Text>
      ) : null}
      <View className="mt-2">
        {people.map((person) => (
          <PersonRow
            key={person.id}
            person={person}
            action={
              <FollowButton compact personId={person.id} name={person.display_name} following={following.has(person.id)} />
            }
          />
        ))}
        {typed && !searching && people.length === 0 && !error ? (
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, marginTop: 10 }}>
            No one by that name yet. Send them your invite link instead.
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Invite rewards: how many friends have joined with your link and hiked,
 * what that's unlocked, and the share button. Counts come from the server.
 */
function Rewards({ profile }: { profile: Profile }) {
  const c = useColors();
  const router = useRouter();
  const { session } = useAuth();
  const { progress, loading } = useInviteProgress();
  const token = useInviteToken();
  const line = progressLine(progress);
  // New here (first 14 days) and haven't said who invited you yet.
  const canName = !loading && !progress.invitedBy && canClaimInviter(session?.user.created_at);
  return (
    <View style={[cardStyle(c), { marginTop: 28, padding: 20 }]}>
      <Text style={{ color: c.climb, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.4 }}>INVITE REWARDS</Text>
      <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.display, fontSize: 20, marginTop: 6, lineHeight: 25 }}>
        {line.headline}
      </Text>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, marginTop: 6, lineHeight: 20 }}>{line.detail}</Text>
      <View style={{ marginTop: 14, gap: 2 }}>
        {REWARDS.map((reward) => {
          const open = isUnlocked(reward.id, progress.counted);
          return (
            <View
              key={reward.id}
              accessible
              accessibilityLabel={`${reward.name}: ${open ? 'unlocked' : `unlocks at ${reward.friends} ${reward.friends === 1 ? 'friend' : 'friends'}`}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}
            >
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: open ? c.fg : withAlpha(c.fg, 0.06),
                }}
              >
                {open ? <Check size={15} strokeWidth={2.6} color={c.bg} /> : <Lock size={13} strokeWidth={2.2} color={c.fgMuted} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: open ? c.fg : c.fg2, fontFamily: fonts.uiSemibold, fontSize: 15 }}>{reward.name}</Text>
                <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 1 }}>{reward.detail}</Text>
              </View>
              <Text style={{ color: open ? c.streak : c.fgFaint, fontFamily: fonts.uiMedium, fontSize: 13 }}>
                {open ? 'Unlocked' : `${reward.friends} ${reward.friends === 1 ? 'friend' : 'friends'}`}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={{ marginTop: 14 }}>
        <PrimaryButton tone="ink" label="Share invite link" onPress={() => shareInvite(profile, token)} />
      </View>
      {canName ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/invited-by')}
          hitSlop={8}
          style={({ pressed }) => ({ alignSelf: 'center', marginTop: 14, minHeight: 32, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
        >
          <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 14 }}>Did someone invite you? Say who</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Invite({ profile }: { profile: Profile }) {
  const c = useColors();
  const reset = useResetInviteLink();
  const confirmReset = () =>
    Alert.alert(
      'Reset your invite link?',
      'Your old link and QR code will still open your profile, but won’t count as your invite. Anyone who already joined with it still follows you.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => reset.mutate(undefined, { onError: (e) => Alert.alert('Couldn’t reset', apiError(e).message) }),
        },
      ],
    );
  // A web link, so a phone without Apex lands on the App Store page instead of nothing.
  const link = inviteUrl(profile.id, useInviteToken());
  return (
    <View className="mt-4 rounded-2xl bg-surface px-5 py-6">
      <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 18 }}>In person</Text>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, marginTop: 6, lineHeight: 20 }}>
        Have them point their camera here, or tell them your username.
      </Text>
      <View className="mt-5 items-center">
        <View style={{ borderRadius: 16, overflow: 'hidden' }}>
          <QrCode value={link} size={196} />
        </View>
        <Text
          selectable
          style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 18, marginTop: 14 }}
        >
          @{profile.username}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={confirmReset}
          disabled={reset.isPending}
          hitSlop={8}
          style={({ pressed }) => ({ marginTop: 14, minHeight: 32, justifyContent: 'center', opacity: pressed || reset.isPending ? 0.6 : 1 })}
        >
          <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 14 }}>
            {reset.isPending ? 'Resetting…' : 'Shared it too widely? Reset link'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function AddFriendsScreen() {
  return (
    <ScrollView
      className="flex-1 bg-bg"
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <SignInGate why="find hikers">
        {(profile) => (
          <>
            <Search />
            <View style={{ marginTop: 24 }}>
              <SuggestedHikers title="People you may know" inset={16} />
            </View>
            <Rewards profile={profile} />
            <Invite profile={profile} />
          </>
        )}
      </SignInGate>
    </ScrollView>
  );
}
