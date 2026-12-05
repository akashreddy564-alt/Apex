/**
 * School and company colors for the verified line under a name. Only colors
 * checked against the school's own brand site are listed; anything else
 * falls back to Apex's accent. Pure, so node tests can run it.
 */
import { contrastRatio } from './contrast.ts';

export interface SchoolColors {
  primary: string;
  secondary: string;
}

/** Keyed by lowercased organization name. */
const KNOWN: Record<string, SchoolColors> = {
  // brand.gatech.edu/our-look/colors (checked 2026-12-05): Gold leads, Navy balances.
  'georgia tech': { primary: '#B39051', secondary: '#051E39' },
  'georgia institute of technology': { primary: '#B39051', secondary: '#051E39' },
  // brand.uga.edu logo guide: Bulldog Red, Arch Black.
  'university of georgia': { primary: '#BA0C2F', secondary: '#000000' },
  uga: { primary: '#BA0C2F', secondary: '#000000' },
};

export function schoolColors(name: string): SchoolColors | null {
  return KNOWN[name.trim().toLowerCase()] ?? null;
}

/**
 * Which of the school's colors to set the words in on this background, and
 * which goes on the seal and stripe. The words must read (≥ 4.5), so a gold
 * on white or a navy on near-black swaps to the other color, or to `fallback`.
 */
export function schoolInk(colors: SchoolColors | null, bg: string, fallback: string): { text: string; mark: string } {
  if (!colors) return { text: fallback, mark: fallback };
  const { primary, secondary } = colors;
  if (contrastRatio(primary, bg) >= 4.5) return { text: primary, mark: secondary };
  if (contrastRatio(secondary, bg) >= 4.5) return { text: secondary, mark: primary };
  return { text: fallback, mark: contrastRatio(secondary, bg) > contrastRatio(primary, bg) ? secondary : primary };
}
