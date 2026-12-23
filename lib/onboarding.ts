/**
 * First-launch onboarding: what you hike for, how far (which sets the goal's
 * default) and a weekly goal. Pure, so it runs under
 * node tests. Distances show in miles and feet like the rest of the app.
 */

export type DistanceBand = 'short' | 'medium' | 'long';

export const DISTANCE_BANDS: readonly { value: DistanceBand; label: string; hint: string }[] = [
  { value: 'short', label: 'Under 5 mi', hint: 'Lake loops and after-work walks' },
  { value: 'medium', label: '5 to 10 mi', hint: 'Most day hikes' },
  { value: 'long', label: '10+ mi', hint: 'Big days and summits' },
];

/** Goal suggestions per band, in display units (miles, feet). Each is one of `GOAL_PRESETS`. */
const SUGGESTED: Record<DistanceBand, { distance: number; elevation: number }> = {
  short: { distance: 5, elevation: 1000 },
  medium: { distance: 10, elevation: 3000 },
  long: { distance: 15, elevation: 5000 },
};

export function suggestedGoal(band: DistanceBand | null, metric: 'distance' | 'elevation'): number {
  return SUGGESTED[band ?? 'medium'][metric];
}

/** Only what the trail catalog can be searched by, so every answer changes what setup shows. */
export const INTERESTS = ['Summits', 'Lakes', 'Waterfalls', 'A bit of everything'] as const;
export type Interest = (typeof INTERESTS)[number];
const EVERYTHING: Interest = 'A bit of everything';

/** "A bit of everything" stands alone: picking it clears the rest, and the other way round. */
export function toggleInterest(list: readonly Interest[], item: Interest): Interest[] {
  if (list.includes(item)) return list.filter((i) => i !== item);
  return item === EVERYTHING ? [EVERYTHING] : [...list.filter((i) => i !== EVERYTHING), item];
}

/** What the goat says back. */
export function interestReply(list: readonly Interest[]): string {
  if (list.length === 0) return 'Tell me what gets you out the door and I’ll look for it near you.';
  if (list.length > 1) return 'Good mix. I’ll look for all of them.';
  switch (list[0]) {
    case 'Summits':
      return 'Summits! Best seat in the house.';
    case 'Lakes':
      return 'Lakes. Pack a snack for the shore.';
    case 'Waterfalls':
      return 'Waterfalls. You’ll hear it before you see it.';
    default:
      return 'Happy anywhere? Same here.';
  }
}

export interface OnboardingAnswers {
  /** Onboarding reached the sign-up step (or was skipped there); it doesn't show again. */
  seen: boolean;
  band: DistanceBand | null;
  interests: Interest[];
}

export function parseOnboarding(raw: unknown): OnboardingAnswers {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const band = DISTANCE_BANDS.find((b) => b.value === r.band)?.value ?? null;
  const interests = Array.isArray(r.interests)
    ? (INTERESTS.filter((i) => (r.interests as unknown[]).includes(i)) as Interest[])
    : [];
  return { seen: r.seen === true, band, interests };
}

/**
 * Steps in order. The first three answers pay off in `trails`; the feed comes
 * right before sign-up, which is what it needs. Sign-up can always be skipped.
 */
export const ONBOARDING_STEPS = ['interests', 'goal', 'location', 'trails', 'feed', 'account'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** Without an account server there's no feed and nothing to sign up for, so both are left out. */
export function onboardingSteps(hasAccounts: boolean): readonly OnboardingStep[] {
  return hasAccounts ? ONBOARDING_STEPS : ONBOARDING_STEPS.filter((s) => s !== 'feed' && s !== 'account');
}
