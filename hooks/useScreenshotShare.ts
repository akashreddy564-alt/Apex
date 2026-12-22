import { requireOptionalNativeModule } from 'expo';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

/** The system's screenshot preview is up for a moment; let it settle first. */
const AFTER_SHOT_MS = 350;

/**
 * While `active`, a screenshot opens the share poster instead of leaving the
 * hiker with a picture of the app. iOS only: Android would need access to all
 * photos for this. Builds from before the listener was added do nothing.
 */
export function useScreenshotShare(active: boolean, onShot: () => void): void {
  const latest = useRef(onShot);
  latest.current = onShot;
  useEffect(() => {
    if (!active || Platform.OS !== 'ios' || requireOptionalNativeModule('ExpoScreenCapture') === null) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let remove: (() => void) | undefined;
    // Loaded only when the native side is there: the import throws without it.
    void import('expo-screen-capture')
      .then(({ addScreenshotListener }) => {
        if (!live) return;
        const sub = addScreenshotListener(() => {
          clearTimeout(timer);
          timer = setTimeout(() => latest.current(), AFTER_SHOT_MS);
        });
        remove = () => sub.remove();
      })
      .catch(() => undefined);
    return () => {
      live = false;
      clearTimeout(timer);
      remove?.();
    };
  }, [active]);
}
