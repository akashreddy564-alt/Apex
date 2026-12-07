/** "Please update": is this build older than the oldest one allowed in (042)? */
export function needsUpdate(currentBuild: string | null | undefined, minBuild: number | null | undefined): boolean {
  if (minBuild == null || !Number.isFinite(minBuild) || minBuild <= 0) return false;
  const current = Number.parseInt(String(currentBuild ?? ''), 10);
  // An unreadable build number never locks anyone out.
  if (!Number.isFinite(current)) return false;
  return current < minBuild;
}

export const APP_STORE_ID = '6842137776';
/** Opens the App Store app straight to Apex's page. */
export const APP_STORE_URL = `itms-apps://apps.apple.com/app/id${APP_STORE_ID}`;
export const APP_STORE_WEB_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;
