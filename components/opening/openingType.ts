import { fonts } from '@/theme/tokens';

/**
 * Type for the screens before sign-in (opening photo, welcome, onboarding).
 * One family, Inter, set tight for titles and plain for labels: no mono
 * eyebrows, no all-caps labels, no display face. `fontWeight: 'normal'`
 * so web does not synthesize a bolder cut over the loaded weight.
 */
export const openingType = {
  /** Small label above a title, in sentence case. */
  eyebrow: { fontFamily: fonts.uiSemibold, fontSize: 13, lineHeight: 18, fontWeight: 'normal' },
  /** Screen title. */
  title: { fontFamily: fonts.uiBold, fontSize: 30, lineHeight: 36, letterSpacing: -0.6, fontWeight: 'normal' },
  /** Text under a title. */
  body: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 23, fontWeight: 'normal' },
} as const;
