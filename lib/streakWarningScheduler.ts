import * as Notifications from 'expo-notifications';

import { streakWarning } from '@/lib/daily/streakWarning';
import { grantQuietly, notificationAccess, supported } from '@/lib/nudgeScheduler';
import { useDailyStore } from '@/stores/dailyStore';

const TAG = 'streak-warning';
const URL = '/trailwords';

let queue: Promise<unknown> = Promise.resolve();

/**
 * Keeps one local reminder in place: 9 pm on the day your Switchback streak
 * would end. Re-placed on every app open and every finish, so playing today
 * moves it to tomorrow and a broken streak clears it. No server involved.
 */
export function refreshStreakWarning(): Promise<void> {
  if (!supported || !useDailyStore.persist.hasHydrated()) return Promise.resolve();
  const run = queue.then(async () => {
    const existing = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
    await Promise.all(
      existing
        .filter((request) => request.content.data?.apex === TAG)
        .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier).catch(() => undefined)),
    );
    const warning = streakWarning(useDailyStore.getState().games.trailwords);
    if (!warning) return;
    let access = await notificationAccess();
    // A streak worth keeping is reason enough for iOS's quiet permission (no
    // prompt; it lands in Notification Center). Hikers who never logged a hike
    // would otherwise never get the warning.
    if (access === 'undecided') {
      await grantQuietly();
      access = await notificationAccess();
    }
    if (access !== 'full' && access !== 'quiet') return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `Your ${warning.streak}-day Switchback streak ends tonight`,
        body: 'Three hours left to solve today’s grid.',
        data: { apex: TAG, url: URL },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: warning.at },
    }).catch(() => undefined);
  });
  queue = run.catch(() => undefined);
  return run;
}

/** Where a tapped streak warning goes, or null when it's some other notification. */
export function streakWarningTapUrl(response: Notifications.NotificationResponse): string | null {
  const data = response.notification.request.content.data as Record<string, unknown> | undefined;
  return data?.apex === TAG ? URL : null;
}
