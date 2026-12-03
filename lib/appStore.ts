/**
 * Apex on the App Store, and when to ask for a rating. Pure, so it runs under node tests.
 */

/** App Store Connect's Apple ID for Apex. */
export const APP_STORE_ID = '6842137776';
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

/** Asking after the first hike is too soon to have an opinion. */
export const REVIEW_AFTER_RANKED = 2;

/**
 * Ask for a rating once per app version, after the hiker has ranked a few hikes.
 * iOS also caps the prompt at three a year, so this only keeps us from wasting them.
 */
export function shouldAskForReview(rankedCount: number, appVersion: string, lastAskedVersion: string | null): boolean {
  return rankedCount >= REVIEW_AFTER_RANKED && lastAskedVersion !== appVersion;
}

/** The share-sheet line that gets someone without Apex to the store. */
export function withStoreLink(message: string): string {
  return `${message}\n\nGet Apex: ${APP_STORE_URL}`;
}
