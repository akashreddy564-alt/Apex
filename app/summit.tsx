import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowDown, ArrowUp, Check, Flame, MapPin, Share2 } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { haptics, PressScale } from '@/components/motion';
import { Avatar } from '@/components/social/Avatar';
import { useColors, useResolvedAppearance } from '@/hooks/useColors';
import { useMyProfile } from '@/hooks/useProfile';
import { SummitVictory } from '@/components/summit/SummitVictory';
import { PLACE_BY_ID, summitCredit, summitDayKey, summitFact, summitPhoto, usePrefetchSummit, useSummitDay, useTodaySummit } from '@/hooks/useSummit';
import { shareSummit } from '@/lib/dailyRemote';
import { searchPlaces } from '@/lib/landmarks';
import {
  cluesFor,
  hintFor,
  MAX_GUESSES,
  proximityTone,
  puzzleNumber,
  regionMapUrl,
  regionWindow,
  reveal,
  shareGridText,
  type CompassPoint,
} from '@/lib/summit';
import { useSettings } from '@/stores/settingsStore';
import { useSummit } from '@/stores/summitStore';
import { withAlpha } from '@/theme/color';
import { cardStyle, fonts, numericStyle, tabletColumn } from '@/theme/tokens';

const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
const ARROW_DEG: Record<CompassPoint, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };

function GuessRow({ placeId, answerId, index }: { placeId: string; answerId: string; index: number }) {
  const c = useColors();
  const guess = PLACE_BY_ID.get(placeId);
  const answer = PLACE_BY_ID.get(answerId);
  if (!guess || !answer) return null;
  const h = hintFor(guess, answer);
  const prox = proximityTone(h);
  const tone = h.correct || prox === 'hot' ? c.streak : prox === 'warm' ? c.climb : c.fg2;
  const borderColor = h.correct ? c.streak : prox === 'hot' ? withAlpha(c.streak, 0.55) : prox === 'warm' ? withAlpha(c.climb, 0.45) : c.raised;
  const bgColor = h.correct ? withAlpha(c.streak, 0.12) : prox === 'hot' ? withAlpha(c.streak, 0.06) : c.surface;
  return (
    <Animated.View
      entering={FadeInDown.duration(280)}
      layout={LinearTransition.duration(200)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        minHeight: 50,
        borderRadius: 14,
        borderWidth: 1,
        borderColor,
        backgroundColor: bgColor,
      }}
      accessibilityLabel={
        h.correct
          ? `Guess ${index + 1}, ${guess.name}, correct`
          : `Guess ${index + 1}, ${guess.name}. ${h.elevationFt == null ? '' : `${Math.abs(h.elevationFt).toLocaleString('en-US')} feet ${h.elevationFt >= 0 ? 'higher' : 'lower'}, `}${h.miles.toLocaleString('en-US')} miles ${h.direction}${h.sameCountry ? ', same country' : ''}${h.sameKind ? ', same kind' : ''}`
      }
    >
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>
          {guess.name}
        </Text>
        {!h.correct && (h.sameCountry || h.sameKind) ? (
          <Text style={{ color: c.streak, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.6, marginTop: 1 }}>
            {[h.sameCountry ? 'SAME COUNTRY' : null, h.sameKind ? 'SAME KIND' : null].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
      </View>
      {h.correct ? (
        <Check size={18} strokeWidth={2.6} color={c.streak} />
      ) : (
        <>
          {h.elevationFt != null ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minWidth: 74, justifyContent: 'flex-end' }}>
              {h.elevationFt >= 0 ? <ArrowUp size={13} strokeWidth={2.4} color={c.climb} /> : <ArrowDown size={13} strokeWidth={2.4} color={c.climb} />}
              <Text style={{ color: tone, fontSize: 13, ...numericStyle('semibold') }}>{Math.abs(h.elevationFt).toLocaleString('en-US')} ft</Text>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 84, justifyContent: 'flex-end' }}>
            <Text style={{ color: tone, fontSize: 13, ...numericStyle('semibold') }}>{h.miles.toLocaleString('en-US')} mi</Text>
            <View style={{ transform: [{ rotate: `${ARROW_DEG[h.direction]}deg` }] }}>
              <ArrowUp size={14} strokeWidth={2.4} color={c.distance} />
            </View>
          </View>
        </>
      )}
    </Animated.View>
  );
}

function FriendsToday({ day }: { day: string }) {
  const c = useColors();
  const { data } = useSummitDay(day);
  if (!data || data.length === 0) return null;
  return (
    <View style={{ marginTop: 16 }}>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>FRIENDS TODAY</Text>
      {data.slice(0, 8).map((r) => (
        <View key={r.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 }}>
          <Avatar name={r.displayName} size={28} path={r.avatarPath} />
          <Text numberOfLines={1} style={{ flex: 1, color: r.isMe ? c.fg : c.fg2, fontFamily: r.isMe ? fonts.uiSemibold : fonts.ui, fontSize: 14 }}>
            {r.isMe ? 'You' : r.displayName}
          </Text>
          <Text style={{ color: c.fg, fontSize: 14, ...numericStyle('semibold') }}>{r.guesses > MAX_GUESSES ? 'X' : r.guesses}/{MAX_GUESSES}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Summit: name today's natural landmark from a zoomed, blurred photo. The
 * kind shows from the start. Each wrong guess says how far and which way
 * (and how much higher or lower, peak to peak), clears the photo and unlocks
 * the next clue. Six guesses, one landmark a day.
 */
export default function SummitScreen() {
  const c = useColors();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const { session } = useMyProfile();
  // Development only: ?day=2026-12-20 plays that day's landmark, to check the list.
  const params = useLocalSearchParams<{ day?: string }>();
  const dayOverride = __DEV__ && typeof params.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.day) ? params.day : undefined;
  const { today, answer, places, guesses, state, shared, streak } = useTodaySummit(dayOverride);
  usePrefetchSummit();
  const guess = useSummit((s) => s.guess);
  const markShared = useSummit((s) => s.markShared);
  const [query, setQuery] = useState('');
  const [sharing, setSharing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** The photo failed to load (offline, or the host refused). Bumping `photoTry` asks again. */
  const [photoFailed, setPhotoFailed] = useState(false);
  const [photoTry, setPhotoTry] = useState(0);
  useEffect(() => setPhotoFailed(false), [answer.id]);
  const dark = useResolvedAppearance() === 'dark';

  const finished = state !== 'playing';
  const wrong = guesses.filter((g) => g !== answer.id).length;
  const { scale, blur } = reveal(wrong, finished);
  const fact = summitFact(answer.id);
  const credit = summitCredit(answer.id);
  const photoW = Math.min(width, 640) - 32;
  const photoH = Math.round(photoW * 0.78);

  // The photo eases out to the next reveal; a wrong guess gives it a little shake.
  const zoom = useSharedValue(scale);
  const shake = useSharedValue(0);
  useEffect(() => {
    zoom.value = withTiming(scale, { duration: finished ? 900 : 520 });
  }, [finished, scale, zoom]);
  const photoStyle = useAnimatedStyle(() => ({ transform: [{ scale: zoom.value }] }));
  const frameStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  const options = useMemo(() => searchPlaces(query, places, guesses), [guesses, places, query]);

  const region = useMemo(() => regionWindow(today, answer, wrong, finished), [today, answer, wrong, finished]);
  const mapUri = useMemo(
    () => (region ? regionMapUrl(region, MAPBOX_TOKEN, dark, Math.round(photoW), 140) : null),
    [region, dark, photoW],
  );
  const clues = useMemo(() => cluesFor(answer, wrong, finished, fact), [answer, wrong, finished, fact]);

  const shareText = async () => {
    try {
      await Share.share({ message: shareGridText(today, guesses, answer, [...PLACE_BY_ID.values()]) });
    } catch {}
  };

  const submit = (id: string) => {
    if (finished) return;
    setQuery('');
    guess(today, id, answer.id);
    if (id === answer.id) {
      haptics.success();
    } else {
      haptics.tapMedium();
      shake.value = withSequence(withTiming(-8, { duration: 50 }), withTiming(8, { duration: 70 }), withSpring(0, { damping: 6, stiffness: 400 }));
    }
  };

  const share = async () => {
    setSharing(true);
    setProblem(null);
    try {
      await shareSummit(today, state === 'won' ? guesses.indexOf(answer.id) + 1 : MAX_GUESSES + 1);
      markShared(today);
      haptics.success();
      void queryClient.invalidateQueries({ queryKey: summitDayKey(today) });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Couldn’t share. Try again.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-bg" contentContainerStyle={[tabletColumn, { padding: 16, paddingBottom: 48 }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>DAILY · #{puzzleNumber(today)}</Text>
          <Text style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 30, lineHeight: 34, marginTop: 4 }}>Summit</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: c.surface, borderWidth: 1, borderColor: c.raised }}>
          <Flame size={14} color={streak.current > 0 ? c.climb : c.fgFaint} fill={streak.current > 0 ? c.climb : 'none'} strokeWidth={1.8} />
          <Text style={{ color: c.fg, fontSize: 13, ...numericStyle('semibold') }}>{streak.current}</Text>
        </View>
      </View>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, marginTop: 6 }}>
        Name today’s natural landmark. Each miss clears the photo and unlocks a clue.
      </Text>

      <Animated.View style={[{ marginTop: 14, width: photoW, height: photoH, borderRadius: 20, overflow: 'hidden', backgroundColor: c.raised }, frameStyle]}>
        <Animated.View style={[{ width: photoW, height: photoH }, photoStyle]}>
          <Image
            key={`${answer.id}:${photoTry}`}
            source={summitPhoto(answer.id)}
            style={{ width: photoW, height: photoH }}
            contentFit="cover"
            blurRadius={blur}
            transition={500}
            accessible={false}
            onError={() => setPhotoFailed(true)}
            onLoad={() => setPhotoFailed(false)}
          />
        </Animated.View>
        {photoFailed ? (
          <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 }}>
            <Text style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 14, textAlign: 'center', lineHeight: 20 }}>
              Today’s photo didn’t load. The clues and map still get you there.
            </Text>
            <PressScale
              accessibilityRole="button"
              accessibilityLabel="Try loading the photo again"
              onPress={() => {
                setPhotoFailed(false);
                setPhotoTry((n) => n + 1);
              }}
              style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: c.border, justifyContent: 'center' }}
            >
              <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 14 }}>Try again</Text>
            </PressScale>
          </View>
        ) : null}
        <View style={{ position: 'absolute', left: 12, bottom: 12, flexDirection: 'row', gap: 5 }}>
          {Array.from({ length: MAX_GUESSES }, (_, i) => {
            const g = guesses[i];
            const color = g == null ? 'rgba(255,255,255,0.35)' : g === answer.id ? c.streak : '#F4F1EA';
            return <View key={i} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color }} />;
          })}
        </View>
      </Animated.View>

      {region ? (
        <View style={{ marginTop: 10, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: c.raised, backgroundColor: c.surface }}>
          {mapUri ? (
            <Image source={{ uri: mapUri }} style={{ width: photoW, height: 140 }} contentFit="cover" transition={350} accessible={false} />
          ) : (
            <View style={{ height: 64, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 11 }}>SEARCH REGION · {region.label.toUpperCase()}</Text>
            </View>
          )}
          <View style={{ position: 'absolute', left: 10, top: 10, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: withAlpha(c.bg, 0.82), borderWidth: 1, borderColor: c.raised }}>
            <MapPin size={11} color={c.climb} strokeWidth={2.2} />
            <Text style={{ color: c.fg, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.8 }}>{region.label.toUpperCase()}</Text>
          </View>
        </View>
      ) : null}

      {!finished && clues.length > 0 ? (
        <View style={{ marginTop: 10, gap: 6 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {clues
              .filter((cl) => !cl.long)
              .map((cl) => (
                <Animated.View
                  key={cl.label}
                  entering={FadeIn.duration(320)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: cl.label === 'TODAY' ? withAlpha(c.climb, 0.14) : c.surface,
                    borderWidth: 1,
                    borderColor: cl.label === 'TODAY' ? withAlpha(c.climb, 0.5) : c.raised,
                  }}
                >
                  <Text style={{ color: cl.label === 'TODAY' ? c.fg : c.fg2, fontFamily: fonts.mono, fontSize: 11 }}>
                    {cl.label === 'TODAY' ? cl.value.toUpperCase() : `${cl.label}: ${cl.value}`}
                  </Text>
                </Animated.View>
              ))}
          </View>
          {clues
            .filter((cl) => cl.long)
            .map((cl) => (
              <Animated.View key={cl.label} entering={FadeIn.duration(320)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.raised }}>
                <Text style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 }}>{cl.value}</Text>
              </Animated.View>
            ))}
        </View>
      ) : null}

      {finished ? (
        <Animated.View entering={FadeIn.duration(400)} style={{ marginTop: 14 }}>
          {state === 'won' ? (
            <SummitVictory guesses={guesses.length} streak={streak.current} best={streak.best} name={answer.name} />
          ) : (
            <>
              <Text style={{ color: c.fgMuted, fontFamily: fonts.uiSemibold, fontSize: 14 }}>Not today. It was</Text>
              <Text style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 28, lineHeight: 32, marginTop: 2 }}>{answer.name}</Text>
            </>
          )}
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, marginTop: 10 }}>
            {[answer.region, answer.country].filter(Boolean).join(', ')}
            {answer.elevationM != null && (answer.kind ?? 'mountain') !== 'trail' ? ` · ${Math.round(answer.elevationM * 3.28084).toLocaleString('en-US')} ft` : ''}
          </Text>
          {fact ? (
            <Text style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, marginTop: 8 }}>
              {fact.replace(/^This place/, answer.name).replace(/this place/g, answer.name)}
            </Text>
          ) : null}
          {credit ? (
            <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(credit.page)} hitSlop={6} style={{ marginTop: 8 }}>
              <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 12 }}>
                Photo: {credit.author} · {credit.licence}
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>
      ) : (
        <View style={{ marginTop: 14 }}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={`Guess ${guesses.length + 1} of ${MAX_GUESSES}: type a landmark`}
            placeholderTextColor={c.fgFaint}
            autoCorrect={false}
            autoCapitalize="words"
            returnKeyType="done"
            accessibilityLabel="Your guess"
            onSubmitEditing={() => {
              if (options.length === 1) submit(options[0]!.id);
            }}
            style={{ minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: c.raised, backgroundColor: c.surface, paddingHorizontal: 14, color: c.fg, fontFamily: fonts.ui, fontSize: 16 }}
          />
          {options.length > 0 ? (
            <View style={{ marginTop: 6, borderRadius: 14, borderWidth: 1, borderColor: c.raised, backgroundColor: c.surface, overflow: 'hidden' }}>
              {options.map((p, i) => (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Guess ${p.name}, ${p.country}`}
                  onPress={() => submit(p.id)}
                  style={({ pressed }) => ({ paddingHorizontal: 14, minHeight: 46, justifyContent: 'center', borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.raised, backgroundColor: pressed ? c.raised : 'transparent' })}
                >
                  <Text style={{ color: c.fg, fontFamily: fonts.uiMedium, fontSize: 15 }}>{p.name}</Text>
                  <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 12 }}>{[p.region, p.country].filter(Boolean).join(', ')}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      )}

      <View style={{ marginTop: 14, gap: 8 }}>
        {[...guesses].reverse().map((id, i) => (
          <GuessRow key={id} placeId={id} answerId={answer.id} index={guesses.length - 1 - i} />
        ))}
      </View>

      {finished ? (
        <View style={[cardStyle(c), { marginTop: 16 }]}>
          {session ? (
            shared ? (
              <Text style={{ color: c.streak, fontFamily: fonts.uiSemibold, fontSize: 14 }}>Shared with friends</Text>
            ) : (
              <PressScale
                to={0.97}
                accessibilityRole="button"
                accessibilityLabel="Share your result to your feed"
                disabled={sharing}
                onPress={() => void share()}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: c.accent, borderRadius: 16, minHeight: 48, opacity: sharing ? 0.6 : 1 }}
              >
                <Share2 size={16} strokeWidth={2} color={c.onAccent} />
                <Text style={{ color: c.onAccent, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Share to your feed</Text>
              </PressScale>
            )
          ) : (
            <PressScale accessibilityRole="button" onPress={() => router.push('/account')} style={{ minHeight: 40, justifyContent: 'center' }}>
              <Text style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 14 }}>Sign in to share your result with friends</Text>
            </PressScale>
          )}
          <PressScale
            to={0.97}
            accessibilityRole="button"
            accessibilityLabel="Share spoiler-free result text"
            onPress={() => void shareText()}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, borderWidth: 1, borderColor: c.raised, minHeight: 44, marginTop: 8 }}
          >
            <Share2 size={15} strokeWidth={2} color={c.fg} />
            <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 14 }}>Share score text</Text>
          </PressScale>
          {problem ? <Text style={{ color: c.disliked, fontFamily: fonts.ui, fontSize: 13, marginTop: 8 }}>{problem}</Text> : null}
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 12 }}>
            {streak.current > 1 ? `${streak.current} days in a row. ` : ''}A new landmark tomorrow.
          </Text>
          <FriendsToday day={today} />
        </View>
      ) : null}
    </ScrollView>
  );
}
