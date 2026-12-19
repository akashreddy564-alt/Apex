const WATERFALLS = 'Waterfalls near me';
const SUMMITS = 'Summits near me';
const EASIER = 'Easier hikes near me';

/**
 * Three starter searches for an empty search box, led by what suits the
 * season: waterfalls March to August, summits September and October, easier
 * hikes November to February. The month is 1 to 12; anything else gets the
 * listed order.
 */
export function suggestedSearches(month: number): string[] {
  if (!Number.isInteger(month) || month < 1 || month > 12) return [WATERFALLS, SUMMITS, EASIER];
  if (month >= 3 && month <= 8) return [WATERFALLS, SUMMITS, EASIER];
  if (month <= 10 && month >= 9) return [SUMMITS, WATERFALLS, EASIER];
  return [EASIER, WATERFALLS, SUMMITS];
}
