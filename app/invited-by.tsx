import { Search } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { haptics, Skeleton } from '@/components/motion';
import { Avatar } from '@/components/social/Avatar';
import { PrimaryButton, SecondaryButton } from '@/components/social/Buttons';
import { useColors } from '@/hooks/useColors';
import { usePeopleSearch, usePerson } from '@/hooks/useFriends';
import { useClaimInviter } from '@/hooks/useInviteProgress';
import { useMyProfile } from '@/hooks/useProfile';
import { apiError } from '@/lib/apiError';
import type { PersonSummary } from '@/lib/friends';
import { canClaimInviter, usablePendingInviter } from '@/lib/invites';
import { useInvites } from '@/stores/inviteStore';
import { withAlpha } from '@/theme/color';
import { fonts } from '@/theme/tokens';

/** A person you can pick. The whole row is the target; no trip to their page from here. */
function Choice({ person, selected, onPress }: { person: PersonSummary; selected: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${person.display_name}, @${person.username}`}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: selected ? c.fg : c.raised,
        backgroundColor: selected ? c.surface : withAlpha(c.surface, 0.6),
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginTop: 8,
      }}
    >
      <Avatar name={person.display_name} path={person.avatar_path} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>
          {person.display_name}
        </Text>
        <Text numberOfLines={1} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>
          @{person.username}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * "Who invited you?": right after a new account picks its username, or from
 * Add friends in the first 14 days. Optional. Filled in from an invite link
 * opened before sign-up, otherwise a name or username search. Naming someone gives
 * you the Trail buddy badge and your first recorded hike counts toward their
 * rewards. With their link's token you're friends at once; without it they
 * get a friend request, so nobody is friended without saying so (039).
 */
export default function InvitedByScreen() {
  const c = useColors();
  const router = useRouter();
  const { uid, session, loading } = useMyProfile();
  const pending = useInvites((s) => s.pendingInviter);
  const clearInviter = useInvites((s) => s.clearInviter);
  const linked = usablePendingInviter(pending, uid);
  const { person: linkedPerson, loading: linkedLoading } = usePerson(linked?.id);
  const [query, setQuery] = useState('');
  const { people, searching, error: searchError } = usePeopleSearch(query);
  const [picked, setPicked] = useState<PersonSummary | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const claim = useClaimInviter();

  const chosen = picked ?? linkedPerson;
  const open = canClaimInviter(session?.user.created_at);

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const skip = () => {
    clearInviter();
    leave();
  };

  const confirm = () => {
    if (!chosen) return;
    setMessage(null);
    // Their link's secret goes only with the person from that link.
    const token = linked && linked.id === chosen.id ? linked.token : null;
    claim.mutate({ inviter: chosen.id, token }, {
      onSuccess: (result) => {
        clearInviter();
        if (result === 'claimed' || result === 'requested') {
          haptics.success();
          leave();
        } else if (result === 'already') setMessage('You’ve already said who invited you.');
        else setMessage('It’s been more than 14 days since you joined, so invites can’t be added now.');
      },
      onError: (e) => setMessage(apiError(e).message),
    });
  };

  if (loading || (linked && linkedLoading)) {
    return (
      <View className="flex-1 bg-bg px-5 pt-6">
        <Skeleton shape="row" count={4} />
      </View>
    );
  }

  const typed = query.trim().length > 0;
  const results = people.filter((p) => p.id !== linkedPerson?.id);

  return (
    <View className="flex-1 bg-bg">
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <Text style={{ color: c.climb, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.4 }}>OPTIONAL</Text>
        <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 28, lineHeight: 32, marginTop: 6 }}>
          Who invited you?
        </Text>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15, marginTop: 8, lineHeight: 21 }}>
          You get a Trail buddy badge, and your first recorded hike helps them unlock new flyovers. From their link
          you’re friends straight away; otherwise they get a friend request.
        </Text>

        {!open ? (
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15, marginTop: 24, lineHeight: 21 }}>
            Invites can be added in the first 14 days after you join.
          </Text>
        ) : (
          <>
            {linkedPerson ? (
              <View style={{ marginTop: 20 }}>
                <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 13 }}>From your invite link</Text>
                <Choice person={linkedPerson} selected={chosen?.id === linkedPerson.id} onPress={() => setPicked(linkedPerson)} />
              </View>
            ) : null}

            <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 13, marginTop: 22 }}>
              {linkedPerson ? 'Someone else?' : 'Find them by name'}
            </Text>
            <View className="mt-2 flex-row items-center rounded-xl border border-raised bg-surface px-3">
              <Search size={17} strokeWidth={2} color={c.fgFaint} />
              <TextInput
                value={query}
                maxLength={40}
                onChangeText={setQuery}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="Their name or username"
                placeholderTextColor={c.fgFaint}
                accessibilityLabel="Search by name or username"
                returnKeyType="search"
                className="flex-1 py-3 pl-2 text-fg"
                style={{ fontFamily: fonts.ui, fontSize: 16 }}
              />
            </View>
            {searchError ? (
              <Text style={{ color: c.disliked, fontFamily: fonts.ui, fontSize: 13, marginTop: 10 }}>{searchError}</Text>
            ) : null}
            <View accessibilityRole="radiogroup">
              {results.map((person) => (
                <Choice key={person.id} person={person} selected={chosen?.id === person.id} onPress={() => setPicked(person)} />
              ))}
            </View>
            {typed && !searching && results.length === 0 && !searchError ? (
              <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, marginTop: 10 }}>No one by that name.</Text>
            ) : null}
          </>
        )}

        {message ? (
          <Text accessibilityLiveRegion="polite" style={{ color: c.disliked, fontFamily: fonts.ui, fontSize: 14, marginTop: 16, lineHeight: 20 }}>
            {message}
          </Text>
        ) : null}
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28, gap: 10, backgroundColor: c.bg }}>
        {open ? (
          <PrimaryButton
            label={chosen ? `${chosen.display_name.split(/\s+/)[0]} invited me` : 'Pick who invited you'}
            disabled={!chosen}
            busy={claim.isPending}
            onPress={confirm}
          />
        ) : null}
        <SecondaryButton label={open ? 'Skip' : 'Done'} onPress={skip} />
      </View>
    </View>
  );
}
