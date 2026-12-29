/**
 * How tall the top three can be so all of it shows above the start slider
 * when Log opens. Pure, so node tests can run it (no `@/` imports).
 */
export const TOP_THREE_GAP = 10;
/** The "Your top three" line and the space around it. */
export const TOP_THREE_TITLE = 52;

const FIRST = { min: 108, max: 196 };
const REST = { min: 84, max: 122 };

export function topThreeHeights(room: number): { first: number; rest: number } {
  const cards = room - TOP_THREE_TITLE - TOP_THREE_GAP;
  const rest = Math.round(Math.min(REST.max, Math.max(REST.min, cards * 0.39)));
  const first = Math.round(Math.min(FIRST.max, Math.max(FIRST.min, cards - rest)));
  return { first, rest };
}
