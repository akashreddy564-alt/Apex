import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { offTrailText, type OffTrail } from '@/lib/offTrailText';

const ID = 'apex-off-trail';

/** Right away, with sound, screen locked or not. Needs full notification permission, asked for in Settings. */
export async function notifyOffTrail(trail: string, off: OffTrail): Promise<void> {
  if (Platform.OS === 'web') return;
  const { title, body } = offTrailText(off);
  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: { title, body: `${trail}. ${body}`, sound: true, data: { apex: 'off-trail' } },
    trigger: null,
  }).catch(() => undefined);
}

export async function clearOffTrail(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.dismissNotificationAsync(ID).catch(() => undefined);
}
