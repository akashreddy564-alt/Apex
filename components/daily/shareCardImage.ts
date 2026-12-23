import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import { Platform, type View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { shareFile } from '@/lib/shareFile';

import { sharePostcard, type ShareOutcome } from './sharePostcard';

/** Shares a card on screen as a picture. Where that can't work (web, no share sheet), shares the words. */
export async function shareCardImage(card: RefObject<View | null>, message: string, dialogTitle: string): Promise<ShareOutcome> {
  try {
    if (Platform.OS !== 'web' && card.current && (await Sharing.isAvailableAsync())) {
      const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
      await shareFile(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle });
      return 'shared';
    }
  } catch {
    // Couldn't make the picture: the words still go.
  }
  return sharePostcard(message);
}
