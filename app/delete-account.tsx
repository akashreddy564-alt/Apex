import { useRouter } from 'expo-router';
import { Image as ImageIcon, List, TrendingUp, User } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Eyebrow } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { useAuth } from '@/hooks/useAuth';
import { deleteErrorMessage } from '@/lib/apiError';
import { revokeAppleSignIn, usesAppleSignIn } from '@/lib/appleToken';
import { hikesToCsv, hikesToGpx, photoLines } from '@/lib/exportData';
import { deleteMyPhotos } from '@/lib/hikePhotos';
import { supabase } from '@/lib/supabase';
import { useComparisonStore } from '@/stores/comparisonStore';
import { useOfflineMaps } from '@/stores/offlineMapsStore';
import { useRankingStore } from '@/stores/rankingStore';
import { useSavedTrails } from '@/stores/savedTrailsStore';
import { useTrailCache } from '@/stores/trailCache';
import { cardStyle, fonts } from '@/theme/tokens';
import { KeyboardDismissRoot } from '@/components/keyboard/KeyboardDismissRoot';

const DELETE_FILL = '#8F3230';
const DELETE_TEXT = '#FDE8E8';

function Row({
  icon,
  title,
  detail,
  first = false,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  first?: boolean;
}) {
  const c = useColors();
  return (
    <View className={`flex-row gap-3 py-3 ${first ? '' : 'border-t border-raised'}`}>
      <View className="h-9 w-9 items-center justify-center rounded-xl border border-raised bg-bg">
        {icon}
      </View>
      <View className="flex-1">
        <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>
          {title}
        </Text>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, marginTop: 2 }}>
          {detail}
        </Text>
      </View>
    </View>
  );
}

export default function DeleteAccountScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { email, session } = useAuth();
  const logs = useTrailCache((s) => s.logs);
  const trails = useTrailCache((s) => s.trails);
  const rankings = useRankingStore((s) => s.rankings);
  const [confirming, setConfirming] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const photoCount = useMemo(
    () => logs.reduce((sum, log) => sum + log.photos.length, 0),
    [logs],
  );
  const trailName = (id: string) => trails.find((trail) => trail.id === id)?.name ?? id;
  const confirmed = phrase === 'DELETE';

  const exportData = async () => {
    const gpx = hikesToGpx(logs, trailName);
    const csv = hikesToCsv(logs, rankings, trailName);
    const photos = photoLines(logs, trails);
    await Share.share({
      title: 'Apex export',
      message: `${gpx}\n\n${csv}\n\n${photos}`,
    });
  };

  const wipeLocal = () => {
    useTrailCache.setState((state) => ({
      logs: [],
      trails: state.trails.filter((trail) => trail.source !== 'user'),
    }));
    useRankingStore.setState({ rankings: [], comparisons: [] });
    useComparisonStore.getState().setAll([]);
    useSavedTrails.setState({ saved: [] });
    useOfflineMaps.getState().clearAll();
  };

  const confirmDelete = async () => {
    if (!confirmed || busy) return;
    if (!supabase || !session) {
      setStatus('Sign in before deleting the account on the server.');
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      // Photos first: the database can't delete storage files itself.
      try {
        await deleteMyPhotos(session.user.id);
      } catch (photoError) {
        setStatus(deleteErrorMessage(photoError, 'Couldn’t delete your photos'));
        return;
      }
      // Apple accounts: revoke Sign in with Apple before the account goes
      // (App Store 5.1.1(v)). If Apple can't be reached, stop so they can retry.
      if (usesAppleSignIn(session.user)) {
        try {
          await revokeAppleSignIn();
        } catch (appleError) {
          setStatus(deleteErrorMessage(appleError, 'Couldn’t disconnect Sign in with Apple'));
          return;
        }
      }
      const { error } = await supabase.rpc('delete_own_account');
      if (error) {
        setStatus(deleteErrorMessage(error));
        return;
      }
      wipeLocal();
      await supabase.auth.signOut();
      setConfirming(false);
      router.replace('/account');
    } catch (error) {
      setStatus(deleteErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 bg-bg" style={{ paddingBottom: insets.bottom }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120 }}>
        <Text
          style={{
            color: c.fg,
            fontFamily: fonts.displayExtraBold,
            fontSize: 30,
            lineHeight: 34,
            marginTop: 8,
          }}
        >
          Delete account
        </Text>
        <Text style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 15, marginTop: 10 }}>
          This permanently removes your account and everything in it. It can't be undone.
        </Text>

        <View style={[cardStyle(c), { marginTop: 22, paddingBottom: 4 }]}>
          <View style={{ marginBottom: 6 }}>
            <Eyebrow>What gets deleted</Eyebrow>
          </View>
          <Row
            first
            icon={<TrendingUp size={16} color={c.fg} strokeWidth={1.75} />}
            title={`${logs.length} hikes`}
            detail="Recorded tracks, logged hikes and notes"
          />
          <Row
            icon={<List size={16} color={c.fg} strokeWidth={1.75} />}
            title="Your rankings"
            detail={`${rankings.length} scores and comparisons`}
          />
          <Row
            icon={<ImageIcon size={16} color={c.fg} strokeWidth={1.75} />}
            title={`${photoCount} photos`}
            detail="Removed from Apex. Copies in your camera roll stay."
          />
          <Row
            icon={<User size={16} color={c.fg} strokeWidth={1.75} />}
            title="Account"
            detail={email ? `${email}, sign-in and preferences` : 'Sign-in and preferences'}
          />
        </View>

        <View style={[cardStyle(c), { marginTop: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
          <View className="mr-3 flex-1">
            <Eyebrow>Before you go</Eyebrow>
            <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15, marginTop: 6 }}>
              Export your data first
            </Text>
            <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 4 }}>
              GPX tracks, a CSV of hikes and scores, and photos
            </Text>
          </View>
          <Pressable accessibilityLabel="Export your data" onPress={() => void exportData()}>
            <Text style={{ color: c.accent, fontFamily: fonts.uiSemibold, fontSize: 15 }}>
              Export
            </Text>
          </Pressable>
        </View>
        {status ? (
          <Text className="mt-3 text-[13px] text-fg-muted">{status}</Text>
        ) : null}
      </ScrollView>

      <View className="absolute bottom-0 left-0 right-0 px-4" style={{ paddingBottom: insets.bottom + 12 }}>
        <Pressable
          accessibilityLabel="Delete account"
          onPress={() => {
            setPhrase('');
            setStatus(null);
            setConfirming(true);
          }}
          className="items-center py-4"
          style={{ borderRadius: 18, backgroundColor: DELETE_FILL }}
        >
          <Text style={{ color: DELETE_TEXT, fontFamily: fonts.uiSemibold, fontSize: 16 }}>
            Delete account
          </Text>
        </Pressable>
        <Text
          style={{
            color: c.fgFaint,
            fontFamily: fonts.ui,
            fontSize: 12,
            textAlign: 'center',
            marginTop: 10,
          }}
        >
          Your data is deleted from our servers right away.
        </Text>
      </View>

      <Modal visible={confirming} transparent animationType="slide" onRequestClose={() => setConfirming(false)}>
        <KeyboardDismissRoot>
        <Pressable className="flex-1 justify-end bg-black/60" onPress={() => setConfirming(false)}>
          <Pressable
            className="rounded-t-3xl bg-bg px-5 pt-4"
            style={{ paddingBottom: insets.bottom + 16 }}
            onPress={() => undefined}
          >
            <View className="mb-4 h-1 w-10 self-center rounded-full bg-border" />
            <Text style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 26 }}>
              Delete everything?
            </Text>
            <Text style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 15, marginTop: 8 }}>
              {logs.length} hikes, your rankings, {photoCount} photos and your account will be
              deleted for good.
            </Text>
            <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 16 }}>
              Type DELETE to confirm
            </Text>
            <TextInput
              value={phrase}
              maxLength={40}
              onChangeText={setPhrase}
              autoCapitalize="characters"
              autoCorrect={false}
              accessibilityLabel="Type DELETE to confirm"
              className="mt-2 border border-border px-3 py-3 text-fg"
              style={{ borderRadius: 14, fontFamily: fonts.uiMedium, fontSize: 16 }}
            />
            {status ? (
              <Text
                accessibilityLiveRegion="polite"
                style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 14, marginTop: 10 }}
              >
                {status}
              </Text>
            ) : null}
            <Pressable
              accessibilityLabel="Confirm delete account"
              accessibilityState={{ busy, disabled: !confirmed || busy }}
              disabled={!confirmed || busy}
              onPress={() => void confirmDelete()}
              className="mt-3 items-center py-4"
              style={{
                borderRadius: 18,
                backgroundColor: confirmed && !busy ? DELETE_FILL : c.raised,
              }}
            >
              <Text
                style={{
                  color: confirmed && !busy ? DELETE_TEXT : c.fgFaint,
                  fontFamily: fonts.uiSemibold,
                  fontSize: 16,
                }}
              >
                {busy ? 'Deleting…' : 'Delete account'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Cancel delete"
              onPress={() => setConfirming(false)}
              className="items-center py-4"
            >
              <Text style={{ color: c.fg2, fontFamily: fonts.uiSemibold, fontSize: 16 }}>
                Cancel
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
        </KeyboardDismissRoot>
      </Modal>
    </View>
  );
}
