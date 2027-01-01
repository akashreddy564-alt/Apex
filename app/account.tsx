import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronRight } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Eyebrow } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { PhotoCreditsLink } from '@/components/opening/PhotoCreditsLink';
import { ScoreBadge } from '@/components/score/ScoreBadge';
import { ChoiceRow } from '@/components/settings/ChoiceRow';
import { TrailGuideRow } from '@/components/settings/TrailGuideRow';
import { Avatar } from '@/components/social/Avatar';
import { PrimaryButton, SecondaryButton } from '@/components/social/Buttons';
import { useMyProfile } from '@/hooks/useProfile';
import { cardStyle, fonts, tabletColumn } from '@/theme/tokens';
import type { Appearance, ScoreStyle } from '@/lib/appearance';
import { pullRemote } from '@/lib/remoteSync';
import { supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TOUR_SEEN_KEY } from '@/hooks/useHomeTour';
import { useOnboarding } from '@/stores/onboardingStore';
import { useSettings } from '@/stores/settingsStore';
import { FirstAscentBadge } from '@/components/profile/FirstAscentBadge';
import { OrgLabel } from '@/components/profile/OrgLabel';
import { FollowCountsRow } from '@/components/social/FollowCountsRow';
import { EmailSignIn } from '@/components/social/EmailSignIn';
import { SignInOptions } from '@/components/social/SignInOptions';

const SCORE_STYLES: { value: ScoreStyle; label: string }[] = [
  { value: 'number', label: 'Number' },
  { value: 'peak', label: 'Peak' },
  { value: 'blaze', label: 'Blaze' },
];

/** One settings card: an eyebrow, an optional heading, then its rows. */
function Section({ eyebrow, title, children }: { eyebrow: string; title?: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[cardStyle(c), { marginBottom: 16 }]}>
      <Eyebrow>{eyebrow}</Eyebrow>
      {title ? (
        <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 20, lineHeight: 24, marginTop: 6 }}>{title}</Text>
      ) : null}
      {children}
    </View>
  );
}

/** Appearance and score style. Personal: they change only this phone. */
function DisplaySettings() {
  const appearance = useSettings((s) => s.appearance);
  const scoreStyle = useSettings((s) => s.scoreStyle);
  const setAppearance = useSettings((s) => s.setAppearance);
  const setScoreStyle = useSettings((s) => s.setScoreStyle);
  const c = useColors();
  return (
    <View style={[cardStyle(c), { marginBottom: 16, gap: 12 }]}>
      <Eyebrow>Appearance</Eyebrow>
      <ChoiceRow<Appearance>
        options={[
          { value: 'system', label: 'System' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
        value={appearance}
        onChange={setAppearance}
      />
      <View style={{ marginTop: 8 }}>
        <Eyebrow>Score style</Eyebrow>
      </View>
      <ChoiceRow<ScoreStyle>
        options={SCORE_STYLES.map((option) => ({
          ...option,
          preview: <ScoreBadge bucket="loved" score={9.4} style={option.value} />,
        }))}
        value={scoreStyle}
        onChange={setScoreStyle}
      />
    </View>
  );
}

export default function AccountScreen() {
  const c = useColors();
  // Keeps the last rows (Terms) clear of the home indicator.
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { configured, email, session, profile, loading: profileLoading } = useMyProfile();
  // Opened from a page that needed an account: signing in goes back to it.
  const { back } = useLocalSearchParams<{ back?: string }>();
  const wasOut = useRef(false);
  const signedIn = session !== null;
  useEffect(() => {
    if (!signedIn) wasOut.current = true;
    else if (back === '1' && wasOut.current && router.canGoBack()) {
      wasOut.current = false;
      router.back();
    }
  }, [back, router, signedIn]);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!configured || !supabase) {
    return (
      <ScrollView className="flex-1 bg-bg" keyboardDismissMode="interactive" contentContainerClassName="px-4 pt-6" contentContainerStyle={[tabletColumn, { paddingBottom: insets.bottom + 32 }]}>
        <DisplaySettings />
        <TrailGuideRow />
        <Section eyebrow="Account" title="On this phone">
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, marginTop: 6 }}>
            Your hikes and rankings are saved on this phone.
          </Text>
        </Section>
        <PhotoCreditsLink />
      </ScrollView>
    );
  }

  const client = supabase;

  const sync = async () => {
    setBusy(true);
    try {
      const result = await pullRemote();
      setStatus(result.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-bg" keyboardDismissMode="interactive" contentContainerClassName="px-4 pt-6" contentContainerStyle={[tabletColumn, { paddingBottom: insets.bottom + 32 }]}>
      <DisplaySettings />
      <TrailGuideRow />
      <Section eyebrow="Account" title={session ? 'Signed in' : 'Sign in'}>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, marginTop: 4 }}>
          {email ? `Signed in as ${email}` : 'Rankings stay private to this account.'}
        </Text>

        {session && !profileLoading ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={profile ? 'Edit profile' : 'Choose a username'}
            onPress={() => router.push('/username')}
            className="mt-4 flex-row items-center gap-3 border-t border-raised pt-4 active:opacity-80"
          >
            {profile ? <Avatar name={profile.display_name} size={40} path={profile.avatar_path} /> : null}
            <View className="flex-1">
              <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>
                {profile ? profile.display_name : 'Choose a username'}
              </Text>
              <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>
                {profile ? `@${profile.username}` : 'Hikers find you by it'}
              </Text>
              {profile ? <OrgLabel personId={profile.id} style={{ marginTop: 4 }} /> : null}
              {profile ? <FirstAscentBadge userId={profile.id} style={{ marginTop: 6 }} /> : null}
            </View>
            <ChevronRight size={18} strokeWidth={1.6} color={c.fgMuted} />
          </Pressable>
        ) : null}
        {profile ? <FollowCountsRow personId={profile.id} /> : null}

        {session ? (
          <View className="mt-4">
            <SecondaryButton
              label="Sign out"
              onPress={() => {
                void client.auth.signOut();
              }}
            />
          </View>
        ) : (
          <SignInOptions
            email={<EmailSignIn />}
          />
        )}

        {session ? (
          <View className="mt-3">
            <SecondaryButton
              label="Sync now"
              disabled={busy}
              onPress={() => {
                void sync();
              }}
            />
          </View>
        ) : null}

        {status ? (
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, lineHeight: 18, marginTop: 14 }}>{status}</Text>
        ) : null}
      </Section>

      {session ? (
        <Section eyebrow="Privacy">
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/blocked')}
            className="mt-2 flex-row items-center justify-between py-3 active:opacity-70"
          >
            <Text className="text-[15px] text-fg">Blocked people</Text>
            <ChevronRight size={18} strokeWidth={1.6} color={c.fgMuted} />
          </Pressable>
          <Pressable
            accessibilityLabel="Delete account"
            onPress={() => router.push('/delete-account')}
            className="flex-row items-center justify-between border-t border-raised py-3 active:opacity-70"
          >
            <Text className="text-[15px] text-fg">Delete account</Text>
            <ChevronRight size={18} strokeWidth={1.6} color={c.fgMuted} />
          </Pressable>
        </Section>
      ) : null}

      {__DEV__ ? <DevReset /> : null}
      <PhotoCreditsLink />
    </ScrollView>
  );
}

/** Dev builds only: see first-launch onboarding and the Home tour again on the next launch. */
function DevReset() {
  const c = useColors();
  const [done, setDone] = useState(false);
  return (
    <Section eyebrow="Developer">
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          useOnboarding.setState({ seen: false });
          void AsyncStorage.removeItem(TOUR_SEEN_KEY);
          setDone(true);
        }}
        className="mt-2 py-3 active:opacity-70"
      >
        <Text className="text-[15px] text-fg">Replay onboarding and tour</Text>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>
          {done ? 'Done. Close and reopen Apex to see them.' : 'Shows them again on the next launch.'}
        </Text>
      </Pressable>
    </Section>
  );
}
