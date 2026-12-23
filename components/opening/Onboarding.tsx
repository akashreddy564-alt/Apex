import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInRight,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppMark } from '@/components/brand/Wordmark';
import { GoatSays } from '@/components/brand/GoatSays';
import { GoalDial } from '@/components/craft/GoalDial';
import { FeedExample } from '@/components/opening/FeedStep';
import { StepTitle } from '@/components/opening/StepTitle';
import { TrailsStep, useSetupTrails } from '@/components/opening/TrailsStep';
import { Welcome } from '@/components/opening/Welcome';
import { ContourTexture, haptics, PressScale } from '@/components/motion';
import { EmailSignIn } from '@/components/social/EmailSignIn';
import { PrimaryButton, SecondaryButton } from '@/components/social/Buttons';
import { Segmented } from '@/components/social/Segmented';
import { SignInOptions } from '@/components/social/SignInOptions';
import { useColors } from '@/hooks/useColors';
import { useMyProfile } from '@/hooks/useProfile';
import { countFirstOpen, countStep } from '@/lib/firstHike';
import {
  DISTANCE_BANDS,
  INTERESTS,
  interestReply,
  onboardingSteps,
  suggestedGoal,
  toggleInterest,
} from '@/lib/onboarding';
import { formatAmount, toStored, type GoalMetric } from '@/lib/weeklyGoal';
import { useGoal } from '@/stores/goalStore';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useOnboarding } from '@/stores/onboardingStore';
import { useSavedTrails } from '@/stores/savedTrailsStore';
import { withAlpha } from '@/theme/color';
import { fonts, numericStyle, tabletColumn } from '@/theme/tokens';

const HEADER_H = 220;

const STEPS = onboardingSteps(isSupabaseConfigured);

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

/** A choice in a row: the whole pill is the target. */
function Chip({ label, hint, selected, role, onPress }: { label: string; hint?: string; selected: boolean; role: 'checkbox' | 'radio'; onPress: () => void }) {
  const c = useColors();
  return (
    <PressScale
      to={0.94}
      haptic={false}
      accessibilityRole={role}
      accessibilityState={role === 'radio' ? { selected } : { checked: selected }}
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      style={{
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: selected ? c.fg : c.raised,
        backgroundColor: selected ? c.fg : c.surface,
        paddingHorizontal: 18,
        minHeight: 48,
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: selected ? c.bg : c.fg2, fontFamily: fonts.uiMedium, fontSize: 16 }}>{label}</Text>
    </PressScale>
  );
}

/** The goat hops when the answer changes, and says something back. */
function GoatReply({ line }: { line: string }) {
  const reduce = useReducedMotion();
  const hop = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduce) return;
    hop.value = withSequence(withTiming(-10, { duration: 130, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 200, easing: Easing.in(Easing.quad) }));
  }, [hop, line, reduce]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: hop.value }] }));
  return (
    <Animated.View style={style} accessibilityLiveRegion="polite">
      <GoatSays size={120} play={false} lines={[line]} />
    </Animated.View>
  );
}

function InterestsStep() {
  const interests = useOnboarding((s) => s.interests);
  const setInterests = useOnboarding((s) => s.setInterests);
  return (
    <View style={{ gap: 28 }}>
      <StepTitle eyebrow="What you love" title="What do you hike for?" body="Pick any. In a moment you’ll see trails near you that have it." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {INTERESTS.map((item) => (
          <Chip key={item} role="checkbox" label={item} selected={interests.includes(item)} onPress={() => setInterests(toggleInterest(useOnboarding.getState().interests, item))} />
        ))}
      </View>
      <GoatReply line={interestReply(interests)} />
    </View>
  );
}

/** The goal being picked; saved only when Continue is tapped, so Skip leaves an existing goal alone. */
type GoalChoice = { metric: GoalMetric; display: number };

function GoalStep({ choice }: { choice: { current: GoalChoice | null } }) {
  const band = useOnboarding((s) => s.band);
  const setBand = useOnboarding((s) => s.setBand);
  // Coming back finds the goal as it was left.
  const [metric, setMetric] = useState<GoalMetric>(() => choice.current?.metric ?? useGoal.getState().metric);
  const [display, setDisplay] = useState(() => choice.current?.display ?? suggestedGoal(band, metric));
  choice.current = { metric, display };

  return (
    <View style={{ gap: 20 }}>
      <StepTitle eyebrow="Your week" title="How far do you usually hike?" body="Your weekly goal sets itself from this. Turn the dial to change it." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole="radiogroup">
        {DISTANCE_BANDS.map((b) => (
          <Chip
            key={b.value}
            role="radio"
            label={b.label}
            hint={b.hint}
            selected={band === b.value}
            onPress={() => {
              setBand(b.value);
              setDisplay(suggestedGoal(b.value, metric));
            }}
          />
        ))}
      </View>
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
      <GoalDial plain metric={metric} display={display} onChange={setDisplay} />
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
  return (
    <View style={{ gap: 20 }}>
      <StepTitle eyebrow="Near you" title="Find trails around you" />
      <GoatSays
        size={132}
        lines={[
          'I’ll show you the trails hikers love near you.',
          'And I’ll keep your route, mile by mile, even with no signal.',
          'Only while you’re using Apex or recording a hike.',
        ]}
      />
    </View>
  );
}

function FeedStep() {
  return (
    <View style={{ gap: 24 }}>
      <StepTitle
        eyebrow="Your feed"
        title="See where your friends hike"
        body="Hikes from people you follow show up on Home. Yours show up for people who follow you, and you can hide any hike."
      />
      <FeedExample />
    </View>
  );
}

function AccountStep() {
  const metric = useGoal((s) => s.metric);
  const target = useGoal((s) => s.target);
  const kept = useSavedTrails((s) => s.saved.find((row) => row.from === 'setup'));
  const ready = `Your goal is ${formatAmount(metric, target)} ${metric === 'elevation' ? 'ft' : 'mi'} a week${kept ? ` and ${kept.name} is saved on Home` : ''}.`;
  return (
    <View style={{ gap: 8 }}>
      <StepTitle
        eyebrow="Account"
        title="You’re all set"
        // Only hikes are backed up: the goal and saved trails stay on this phone.
        body={`${ready} Sign in to back up the hikes you log and follow friends. Logging works without it.`}
      />
      <SignInOptions email={<EmailSignIn />} />
    </View>
  );
}

/**
 * First launch: what you hike for and how far, then real trails near you that
 * fit, a look at the feed, and sign-up (skippable), before the Apex intro plays. Every step has a way out; nothing here blocks the app.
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
  const found = useSetupTrails(step === 'trails', interests, band);
  const scroll = useRef<ScrollView>(null);
  const finished = useRef(false);
  const [exiting, setExiting] = useState(false);
  const goalChoice = useRef<GoalChoice | null>(null);
  // The goat's hello comes first, before the questions.
  const [welcomed, setWelcomed] = useState(false);

  useEffect(() => {
    void countFirstOpen();
  }, []);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    setExiting(true);
    Keyboard.dismiss();
    markSeen();
    void countStep('setup_done');
    onDone();
  };

  // Reaching sign-up counts as seen: a cold start from the email link won't replay this.
  useEffect(() => {
    if (step !== 'account') return;
    markSeen();
    // Every question is behind them, and the email link can restart the app from here.
    void countStep('setup_done');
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
            <AppMark size={30} />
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
          {step === 'goal' ? <GoalStep choice={goalChoice} /> : null}
          {step === 'interests' ? <InterestsStep /> : null}
          {step === 'location' ? <LocationStep /> : null}
          {step === 'trails' ? <TrailsStep find={found} /> : null}
          {step === 'feed' ? <FeedStep /> : null}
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
          <PrimaryButton label={step === 'interests' && interests.length === 0 ? 'Not sure yet' : 'Continue'} onPress={next} />
        )}
      </View>
    </Animated.View>
  );
}
