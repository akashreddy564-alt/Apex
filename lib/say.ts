import { AccessibilityInfo } from 'react-native';

/** Says something to a screen reader. Queued, so it doesn't cut off other speech. */
export function say(words: string): void {
  AccessibilityInfo.announceForAccessibilityWithOptions?.(words, { queue: true });
}
