import { Lock, Play, Share2 } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { shareCardImage } from '@/components/daily/shareCardImage';
import { haptics, PressScale } from '@/components/motion';
import { HikePoster, POSTER_H, POSTER_W } from '@/components/share/HikePoster';
import { usePhotoUri } from '@/hooks/usePhotoUri';
import { describePlacement } from '@/lib/ranking';
import { scoreBadgeContent } from '@/lib/scoreBadge';
import { posterFacts, ridgeHeights } from '@/lib/shareHike';
import { weeklyStreak } from '@/lib/streak';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';
import { fonts } from '@/theme/tokens';

export const SHARE_BG = '#0C0E0D';
/** How long Share waits for your photo before saying it didn't load. */
const PHOTO_WAIT_MS = 8000;
const BONE = '#EDE6D6';
const TEXT = '#F4F1EA';

/** Everything the poster needs for one hike. Null while the hike or its trail isn't here. */
export function useHikePoster(logId: string | null) {
  const log = useTrailCache((st) => (logId ? (st.logs.find((l) => l.id === logId) ?? null) : null));
  const trail = useTrailCache((st) => (log ? (st.trails.find((t) => t.id === log.trail_id) ?? null) : null));
  const logs = useTrailCache((st) => st.logs);
  const rankings = useRankingStore((st) => st.rankings);
  return useMemo(() => {
    if (!log || !trail) return null;
    const upTo = logs.filter((l) => !l.date_unknown && l.created_at <= log.created_at).map((l) => l.created_at);
    const streak = log.date_unknown ? 0 : weeklyStreak(upTo, new Date(log.created_at)).weeks;
    const placed = describePlacement(rankings, trail.id);
    const badge = placed ? scoreBadgeContent(placed.ranking.bucket, placed.count, placed.score) : null;
    return {
      facts: posterFacts(log, trail, streak),
      heights: ridgeHeights(log, trail),
      score: badge ? { bucket: badge.tone, value: badge.value, label: badge.label } : null,
      photo: log.photos[0] ?? null,
      hasRoute: (log.recorded_path?.coordinates.length ?? 0) >= 2,
    };
  }, [log, trail, logs, rankings]);
}

/** The poster for one hike and the ways to send it. Always dark, so the picture is the light in the room. */
export function HikeShareView({
  logId,
  header,
  headerHeight = 44,
  onFlyover,
  flyoverLocked = false,
  onDone,
}: {
  logId: string;
  header: ReactNode;
  headerHeight?: number;
  /** Offered when the hike has a route to fly. */
  onFlyover?: () => void;
  /** Flyovers aren't unlocked yet: the button asks for an invite instead. */
  flyoverLocked?: boolean;
  /** Adds a Done under Share, for the end of the after-hike steps. */
  onDone?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const reduce = useReducedMotion();
  const poster = useHikePoster(logId);
  const card = useRef<View>(null);
  const [play, setPlay] = useState(true);
  const [useOwnPhoto, setUseOwnPhoto] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const photoUri = usePhotoUri(poster?.photo ?? '', attempt);
  const photo = useOwnPhoto && photoUri ? photoUri : null;
  // What the poster should show now, and the last photo it drew or gave up on.
  const wanted = useRef<{ photo: boolean; uri: string }>({ photo: false, uri: '' });
  wanted.current = { photo: useOwnPhoto && Boolean(poster?.photo), uri: photoUri };
  const settled = useRef<{ uri: string; drawn: boolean } | null>(null);

  useEffect(() => {
    setPlay(true);
    setUseOwnPhoto(true);
    setNote(null);
  }, [logId]);

  /** True once the photo is on the poster, or it's the drawing. False when the photo won't load. */
  const photoDrawn = async (): Promise<boolean> => {
    const until = Date.now() + PHOTO_WAIT_MS;
    for (;;) {
      const { photo: shows, uri } = wanted.current;
      if (!shows) return true;
      if (uri && settled.current?.uri === uri) return settled.current.drawn;
      if (Date.now() >= until) return false;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  };

  if (!poster) return null;
  const canFly = Boolean(onFlyover) && poster.hasRoute;
  // Locked, the invite gets a row of its own above Done.
  const invite = canFly && flyoverLocked;
  const footer = 54 + (invite ? 58 : 0) + ((canFly && !invite) || onDone ? 54 : 0) + 24;
  const toggle = poster.photo ? 48 : 0;
  const room = screenH - insets.top - insets.bottom - headerHeight - footer - toggle - 44;
  const width = Math.floor(Math.min(screenW - 40, (room * POSTER_W) / POSTER_H, 420));

  const share = async () => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    // Finish the route's trace first, so the picture is never half drawn.
    setPlay(false);
    const [drawn] = await Promise.all([photoDrawn(), new Promise((resolve) => setTimeout(resolve, 80))]);
    if (!drawn) {
      // Load it again now, so the next tap has a photo to wait for.
      settled.current = null;
      setAttempt((n) => n + 1);
      setBusy(false);
      setNote('Your photo didn’t load. Try again, or share the drawing.');
      return;
    }
    const { hero, title } = poster.facts;
    const words = `${title.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase())}: ${hero.value.toLowerCase()} ${hero.label}. On Apex.`;
    const outcome = await shareCardImage(card, words, 'Share your hike');
    setBusy(false);
    if (outcome === 'shared') haptics.success();
    setNote(outcome === 'copied' ? 'Copied to share.' : outcome === 'failed' ? 'Couldn’t share. Try again.' : null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: SHARE_BG, paddingBottom: insets.bottom + 12 }}>
      {header}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View
          entering={reduce ? undefined : FadeInDown.duration(420).springify().damping(18)}
          style={{ borderRadius: 24, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 30, shadowOffset: { width: 0, height: 20 } }}
          accessible
          accessibilityLabel={`${poster.facts.title}, ${poster.facts.hero.value} ${poster.facts.hero.label}${poster.score ? `, rated ${poster.score.value ?? poster.score.label}` : ''}`}
        >
          <View style={{ borderRadius: 24, overflow: 'hidden' }}>
            <HikePoster ref={card} facts={poster.facts} heights={poster.heights} width={width} play={play} score={poster.score} photo={photo} photoAttempt={attempt} onPhoto={(drawn) => { settled.current = { uri: photoUri, drawn }; }} />
          </View>
        </Animated.View>
      </View>

      {poster.photo ? (
        <View accessibilityRole="radiogroup" style={{ height: toggle, flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
          {(['Your photo', 'Drawing'] as const).map((label, i) => {
            const on = useOwnPhoto === (i === 0);
            return (
              <Pressable key={label} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={() => { haptics.select(); if (!on) settled.current = null; setUseOwnPhoto(i === 0); }} hitSlop={6}>
                <View style={{ height: 34, paddingHorizontal: 16, borderRadius: 17, justifyContent: 'center', backgroundColor: on ? '#2D3330' : 'transparent' }}>
                  <Text style={{ color: on ? TEXT : '#A3A69E', fontFamily: fonts.uiSemibold, fontSize: 13 }}>{label}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={{ paddingHorizontal: 20 }}>
        {note ? (
          <Animated.Text accessibilityLiveRegion="polite" entering={FadeIn} style={{ color: '#A3A69E', fontFamily: fonts.ui, fontSize: 13, textAlign: 'center', marginBottom: 8 }}>
            {note}
          </Animated.Text>
        ) : null}
        <PressScale
          accessibilityRole="button"
          accessibilityLabel="Share image"
          accessibilityState={{ busy }}
          onPress={() => void share()}
          style={{ height: 54, borderRadius: 18, backgroundColor: BONE, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' }}
        >
          <Share2 size={18} strokeWidth={2.1} color="#0B0B0C" />
          <Text style={{ color: '#0B0B0C', fontFamily: fonts.uiSemibold, fontSize: 16 }}>{busy ? 'Getting it ready' : 'Share'}</Text>
        </PressScale>
        {invite ? (
          <PressScale
            accessibilityRole="button"
            accessibilityLabel="Invite a friend to see your flyover"
            onPress={onFlyover!}
            style={{ height: 50, marginTop: 8, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(237,230,214,0.32)', flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center' }}
          >
            <Lock size={15} strokeWidth={2.2} color={BONE} />
            <Text style={{ color: TEXT, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Invite a friend to see your flyover</Text>
          </PressScale>
        ) : null}
        {(canFly && !invite) || onDone ? (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
            {canFly && !invite ? (
              <FootButton label="Flyover video" onPress={onFlyover!} icon={<Play size={14} strokeWidth={2} color={TEXT} fill={TEXT} />} />
            ) : null}
            {onDone ? <FootButton label="Done" onPress={onDone} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function FootButton({ label, onPress, icon }: { label: string; onPress: () => void; icon?: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ flex: 1 }}>
      <View style={{ height: 48, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }}>
        {icon}
        <Text style={{ color: TEXT, fontFamily: fonts.uiSemibold, fontSize: 15 }}>{label}</Text>
      </View>
    </Pressable>
  );
}
