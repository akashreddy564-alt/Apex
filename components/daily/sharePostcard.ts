import { Share } from 'react-native';

export type ShareOutcome = 'shared' | 'copied' | 'dismissed' | 'failed';

/**
 * The system share sheet when the phone has one. A browser without
 * `navigator.share` copies the postcard instead of failing quietly.
 */
export async function sharePostcard(message: string): Promise<ShareOutcome> {
  try {
    const result = await Share.share({ message });
    if (result.action === Share.dismissedAction) return 'dismissed';
    return 'shared';
  } catch {
    const clipboard = (globalThis as { navigator?: { clipboard?: { writeText?: (value: string) => Promise<void> } } }).navigator
      ?.clipboard;
    try {
      if (!clipboard?.writeText) return 'failed';
      await clipboard.writeText(message);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
}
