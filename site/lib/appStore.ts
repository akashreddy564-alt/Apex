/** Apex on the App Store. The id is App Store Connect's Apple ID for the app. */
export const APP_STORE_ID = "6842137776";
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

/** For the animated buttons, which render a <button> and can't be a link. */
export function openAppStore() {
  window.location.assign(APP_STORE_URL);
}
