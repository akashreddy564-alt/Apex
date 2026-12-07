import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { Check, MapPin, Mountain } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInRight,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoalDial } from '@/components/craft/GoalDial';
import { Welcome } from '@/components/opening/Welcome';
import { ContourTexture, haptics, PressScale } from '@/components/motion';
import { EmailSignIn } from '@/components/social/EmailSignIn';
import { PrimaryButton, SecondaryButton } from '@/components/social/Buttons';
import { Segmented } from '@/components/social/Segmented';
import { SignInOptions } from '@/components/social/SignInOptions';
import { useColors } from '@/hooks/useColors';
import { useMyProfile } from '@/hooks/useProfile';
import {
  DISTANCE_BANDS,
  INTERESTS,
  ONBOARDING_STEPS,
  suggestedGoal,
  toggleInterest,
  type DistanceBand,
} from '@/lib/onboarding';
import { toStored, type GoalMetric } from '@/lib/weeklyGoal';
import { useGoal } from '@/stores/goalStore';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useOnboarding } from '@/stores/onboardingStore';
import { withAlpha } from '@/theme/color';
import { displayXL, fonts, numericStyle, tabletColumn } from '@/theme/tokens';

const HEADER_H = 220;

/** Without an account server (a local-only copy of Apex) there's nothing to sign up for, so that step is left out. */
const STEPS = isSupabaseConfigured ? ONBOARDING_STEPS : ONBOARDING_STEPS.filter((s) => s !== 'account');

/** One thin bar per step; the current one fills as you arrive. */
function Progress({ index }: { index: number }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 6, flex: 1 }} accessibilityLabel={`Step ${index + 1} of ${STEPS.length}`}>
      {STEPS.map((step, i) => (
        <Segment key={step} done={i <= index} color={c.fg} track={c.raised} />
      ))}
    </View>
  );
}

function Segment({ done, color, track }: { done: boolean; color: string; track: string }) {
  const reduceMotion = useReducedMotion();
  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: withTiming(done ? 1 : 0, { duration: reduceMotion ? 0 : 420, easing: Easing.out(Easing.cubic) }) }],
  }));
  return (
    <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View style={[{ height: 4, borderRadius: 2, backgroundColor: color, transformOrigin: 'left' }, fill]} />
    </View>
  );
}

function Title({ eyebrow, title, body }: { eyebrow: string; title: string; body: string }) {
  const c = useColors();
  return (
    <View>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.4 }}>{eyebrow}</Text>
      {/* Display type grows with the system text size only so far: at the largest sizes it wrapped a word per line. */}
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={{ ...displayXL, lineHeight: undefined, color: c.fg, marginTop: 10 }}>
        {title}
      </Text>
      <Text maxFontSizeMultiplier={1.8} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 16, marginTop: 10 }}>{body}</Text>
    </View>
  );
}

/** A big choice card: the whole card is the target, with a check when picked. */
function ChoiceCard({ label, hint, selected, onPress }: { label: string; hint: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <PressScale
      to={0.98}
      haptic={false}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label}. ${hint}`}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 18,
        borderWidth: 1.5,
        borderColor: selected ? c.fg : c.raised,
        backgroundColor: selected ? c.surface : withAlpha(c.surface, 0.6),
        paddingHorizontal: 18,
        paddingVertical: 16,
        gap: 14,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 18 }}>{label}</Text>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, marginTop: 3 }}>{hint}</Text>
      </View>
      <View
        style={{
          width: 26,
          height: 26,
          borderRadius: 13,
          borderWidth: selected ? 0 : 1.5,
          borderColor: c.borderStrong,
          backgroundColor: selected ? c.fg : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {selected ? (
          <Animated.View entering={FadeIn.duration(140)}>
            <Check size={16} strokeWidth={2.6} color={c.bg} />
          </Animated.View>
        ) : null}
      </View>
    </PressScale>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <PressScale
      to={0.94}
      haptic={false}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      style={{
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: selected ? c.fg : c.raised,
        backgroundColor: selected ? c.fg : c.surface,
        paddingHorizontal: 16,
        minHeight: 44,
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: selected ? c.bg : c.fg2, fontFamily: fonts.uiMedium, fontSize: 15 }}>{label}</Text>
    </PressScale>
  );
}

function DistanceStep() {
  const band = useOnboarding((s) => s.band);
  const setBand = useOnboarding((s) => s.setBand);
  return (
    <View style={{ gap: 28 }}>
      <Title eyebrow="ABOUT YOU" title="How far do you usually hike?" body="Apex sizes your first weekly goal from this." />
      <View style={{ gap: 12 }} accessibilityRole="radiogroup">
        {DISTANCE_BANDS.map((b) => (
          <ChoiceCard key={b.value} label={b.label} hint={b.hint} selected={band === b.value} onPress={() => setBand(b.value as DistanceBand)} />
        ))}
      </View>
    </View>
  );
}

/** The goal being picked; saved only when Continue is tapped, so Skip leaves an existing goal alone. */
type GoalChoice = { metric: GoalMetric; display: number };

function GoalStep({ choice }: { choice: { current: GoalChoice | null } }) {
  const band = useOnboarding((s) => s.band);
  const [metric, setMetric] = useState<GoalMetric>(() => useGoal.getState().metric);
  const [display, setDisplay] = useState(() => suggestedGoal(band, metric));
  choice.current = { metric, display };

  return (
    <View style={{ gap: 20 }}>
      <Title eyebrow="WEEKLY GOAL" title="Set a goal for the week" body="A ring on Home fills as you hike. Change it any time." />
      <Segmented
        options={[
          { value: 'distance', label: 'Distance' },
          { value: 'elevation', label: 'Climb' },
        ]}
        value={metric}
        onChange={(next) => {
          haptics.select();
          setMetric(next);
          setDisplay(suggestedGoal(band, next));
        }}
      />
      {/* The same dial as the weekly goal screen, so it feels the same both places. */}
      <GoalDial metric={metric} display={display} onChange={setDisplay} />
    </View>
  );
}

function InterestsStep() {
  const interests = useOnboarding((s) => s.interests);
  const setInterests = useOnboarding((s) => s.setInterests);
  return (
    <View style={{ gap: 28 }}>
      <Title eyebrow="WHAT YOU LOVE" title="What do you hike for?" body="Pick any that fit, or skip this." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {INTERESTS.map((item) => (
          <Chip key={item} label={item} selected={interests.includes(item)} onPress={() => setInterests(toggleInterest(interests, item))} />
        ))}
      </View>
    </View>
  );
}

/** Same key the Log tab's location explainer uses, so it isn't asked twice. */
const LOCATION_EXPLAINER_KEY = 'apex-location-explainer-accepted';

/** Asks for location once; whatever the answer, onboarding moves on. */
async function askForLocation(): Promise<boolean> {
  await AsyncStorage.setItem(LOCATION_EXPLAINER_KEY, '1').catch(() => {});
  const permission = await Location.requestForegroundPermissionsAsync().catch(() => null);
  return permission?.granted === true;
}

function LocationStep() {
  const c = useColors();
  return (
    <View style={{ gap: 24 }}>
      <Title
        eyebrow="NEAR YOU"
        title="Find trails around you"
        body="Apex uses your location to show popular trails nearby and to record your route. Only while you’re using the app."
      />
      <View style={{ gap: 12 }}>
        {[
          ['Popular trails near you', 'The trails other Apex hikers love, close to home.'],
          ['Your route, mile by mile', 'Every switchback and foot of climb, even with no signal.'],
        ].map(([title, hint]) => (
          <View key={title} style={{ flexDirection: 'row', gap: 14, alignItems: 'center', padding: 16, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: c.raised }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(c.climb, 0.12) }}>
              <MapPin size={19} strokeWidth={1.9} color={c.climb} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>{title}</Text>
              <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>{hint}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function AccountStep() {
  return (
    <View style={{ gap: 8 }}>
      <Title
        eyebrow="ACCOUNT"
        title="Save your hikes"
        body="Sign in to back up your hikes and hike with friends. Logging works without it."
      />
      <SignInOptions email={<EmailSignIn />} />
    </View>
  );
}

/**
 * First launch: three quick questions, then sign-up (skippable), before the
 * Apex intro plays. Every step has a way out; nothing here blocks the app.
 */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const band = useOnboarding((s) => s.band);
  const interests = useOnboarding((s) => s.interests);
  const markSeen = useOnboarding((s) => s.markSeen);
  const { session } = useMyProfile();
  const step = STEPS[index]!;
  const scroll = useRef<ScrollView>(null);
  const finished = useRef(false);
  const [exiting, setExiting] = useState(false);
  const goalChoice = useRef<GoalChoice | null>(null);
  // The goat's hello comes first, before the questions.
  const [welcomed, setWelcomed] = useState(false);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    setExiting(true);
    Keyboard.dismiss();
    markSeen();
    onDone();
  };

  // Reaching sign-up counts as seen: a cold start from the email link won't replay this.
  useEffect(() => {
    if (step === 'account') markSeen();
  }, [markSeen, step]);

  // Signed in on the last step (Apple, Google, code, or the link coming back): move on.
  useEffect(() => {
    if (step === 'account' && session) {
      haptics.success();
      const t = setTimeout(finish, 450);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, step]);

  const next = () => {
    if (step === 'goal' && goalChoice.current) {
      const { metric, display } = goalChoice.current;
      useGoal.getState().setMetric(metric);
      useGoal.getState().setTarget(toStored(metric, display));
    }
    Keyboard.dismiss();
    if (index < STEPS.length - 1) {
      setIndex(index + 1);
      scroll.current?.scrollTo({ y: 0, animated: false });
    } else finish();
  };
  const back = () => index > 0 && setIndex(index - 1);

  const canContinue = step !== 'distance' || band !== null;
  const entering = reduceMotion ? FadeIn.duration(1) : FadeInRight.duration(340).easing(Easing.out(Easing.cubic)).withInitialValues({ transform: [{ translateX: 28 }] });

  if (!welcomed) {
    return (
      <Animated.View
        accessibilityViewIsModal
        exiting={reduceMotion ? undefined : FadeOut.duration(260)}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg, zIndex: 50 }}
      >
        <Welcome
          onStart={() => {
            haptics.tapMedium();
            setWelcomed(true);
          }}
        />
      </Animated.View>
    );
  }

  return (
    <Animated.View
      pointerEvents={exiting ? 'none' : 'auto'}
      // Screen readers stay inside onboarding, not on the app underneath (iOS).
      accessibilityViewIsModal
      // Fades away to the splash-colored first frame of the Apex intro underneath.
      exiting={reduceMotion ? undefined : FadeOut.duration(320)}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg, zIndex: 50 }}
    >
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: HEADER_H + insets.top }}>
        <ContourTexture seed="onboarding" width={width} height={HEADER_H + insets.top} opacity={0.55} color={withAlpha(c.climb, 0.3)} />
      </View>

      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 44 + insets.top }}>
        {index > 0 ? (
          <PressScale to={0.9} accessibilityRole="button" accessibilityLabel="Back" onPress={back} hitSlop={10} style={{ minWidth: 44, minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 15 }}>Back</Text>
          </PressScale>
        ) : (
          <View style={{ width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center' }}>
            <Mountain size={22} strokeWidth={1.8} color={c.fg} />
          </View>
        )}
        <Progress index={index} />
        {step === 'account' ? (
          // "Not now" at the bottom is the way out here; one exit, not two.
          <View style={{ width: 44 }} />
        ) : (
          <PressScale
            to={0.9}
            accessibilityRole="button"
            accessibilityLabel="Skip this question"
            // One question at a time: a stray tap can't skip the whole setup.
            onPress={() => {
              haptics.select();
              if (index >= STEPS.length - 1) {
                finish();
                return;
              }
              setIndex(index + 1);
              scroll.current?.scrollTo({ y: 0, animated: false });
            }}
            hitSlop={10}
            style={{ minWidth: 44, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' }}
          >
            <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 15 }}>Skip</Text>
          </PressScale>
        )}
      </View>

      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={[tabletColumn, { paddingHorizontal: 20, paddingTop: 36, paddingBottom: 24 }]}
        keyboardShouldPersistTaps="handled"
        // The number pad has no Return key: dragging the page puts it away.
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        {/* Entering only: an exit animation inside a ScrollView can leave the old step's chips drawn over the button on iOS. */}
        <Animated.View key={step} entering={entering}>
          {step === 'distance' ? <DistanceStep /> : null}
          {step === 'goal' ? <GoalStep choice={goalChoice} /> : null}
          {step === 'interests' ? <InterestsStep /> : null}
          {step === 'location' ? <LocationStep /> : null}
          {step === 'account' ? <AccountStep /> : null}
        </Animated.View>
      </ScrollView>

      {/* Solid and on top, so content scrolled beneath never shows through the button. */}
      <View
        style={{
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: insets.bottom + 16,
          backgroundColor: c.bg,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: c.raised,
          zIndex: 2,
          elevation: 2,
        }}
      >
        {step === 'account' ? (
          <SecondaryButton label="Not now" onPress={finish} />
        ) : step === 'location' ? (
          <PrimaryButton
            label="Allow location"
            onPress={() => {
              void askForLocation().then((granted) => {
                if (granted) haptics.success();
                next();
              });
            }}
          />
        ) : (
          <PrimaryButton label={step === 'interests' && interests.length === 0 ? 'Not sure yet' : 'Continue'} disabled={!canContinue} onPress={next} />
        )}
      </View>
    </Animated.View>
  );
}
