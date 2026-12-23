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
    // Loaded only when the native side is there: it throws without it.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { addScreenshotListener } = require('expo-screen-capture') as typeof import('expo-screen-capture');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = addScreenshotListener(() => {
      clearTimeout(timer);
      timer = setTimeout(() => latest.current(), AFTER_SHOT_MS);
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [active]);
}
