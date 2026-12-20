import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import { requireOptionalNativeModule } from 'expo';

import { shouldAskForReview } from '@/lib/appStore';

const ASKED_KEY = 'apex.review.askedVersion';
// The ranking modal fades out first; iOS can drop the prompt over a closing modal.
const AFTER_CLOSE_MS = 900;

/** After a ranked hike settles, maybe show the system rating prompt. Never throws. */
export async function maybeAskForReview(rankedCount: number): Promise<void> {
  try {
    const version = Application.nativeApplicationVersion ?? 'dev';
    const asked = await AsyncStorage.getItem(ASKED_KEY);
    if (!shouldAskForReview(rankedCount, version, asked)) return;
    // 1.0.4 builds don't have the native module; the prompt waits for 1.0.5.
    if (requireOptionalNativeModule('ExpoStoreReview') === null) return;
    const StoreReview = await import('expo-store-review');
    if (!(await StoreReview.isAvailableAsync())) return;
    await AsyncStorage.setItem(ASKED_KEY, version);
    await new Promise((resolve) => setTimeout(resolve, AFTER_CLOSE_MS));
    await StoreReview.requestReview();
  } catch {
    // A missed rating prompt is never worth an error.
  }
}
