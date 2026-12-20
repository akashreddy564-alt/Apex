import { requireOptionalNativeModule } from 'expo';
import { AppState, Platform } from 'react-native';

import { dateKey } from '@/lib/daily/date';
import { landmarkFor, switchbackPhotoName, switchbackTimeline, type SwitchbackWidgetProps } from '@/lib/switchbackWidget';
import { ensureWidgetImage, pruneWidgetImages, widgetImagePath } from '@/lib/widgetImages';
import { plistSafe } from '@/lib/widgetProps';
import { useDailyStore } from '@/stores/dailyStore';

type Widget = import('expo-widgets').Widget<SwitchbackWidgetProps>;

let widget: Widget | null | undefined;

/** The widget, or null on Android, web, and builds without it (loading it there throws). */
function load(): Widget | null {
  if (widget !== undefined) return widget;
  widget = null;
  if (Platform.OS !== 'ios' || !requireOptionalNativeModule('ExpoWidgets')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    widget = (require('@/widgets/Switchback') as { default: Widget }).default;
  } catch {
    widget = null;
  }
  return widget;
}

let last = '';

function push(): void {
  const w = load();
  if (!w) return;
  const entries = switchbackTimeline(useDailyStore.getState().games.trailwords, new Date(), (day) =>
    widgetImagePath(switchbackPhotoName(day)),
  );
  // Reloads are budgeted by iOS: only when what the widget shows changed.
  const key = JSON.stringify(entries.map((e) => e.props));
  if (key === last) return;
  last = key;
  try {
    w.updateTimeline(entries.map((e) => ({ date: e.date, props: plistSafe(e.props) })));
  } catch {
    // Widget extension missing or the system declined; the app carries on.
  }
}

/** Today's and the next six days' photos, saved for the widget; older ones deleted. */
async function savePhotos(): Promise<void> {
  if (!load()) return;
  const now = new Date();
  const days = Array.from({ length: 7 }, (_, i) => dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)));
  const names = days.map(switchbackPhotoName);
  for (const [i, day] of days.entries()) await ensureWidgetImage(names[i]!, landmarkFor(day).url);
  pruneWidgetImages('sb-', names);
  push();
}

/**
 * Keeps the Switchback widget current: the week's photos, today's solve, and
 * the streak. Runs at launch, on each solve, and as the app comes and goes.
 * Returns a stop function.
 */
export function startSwitchbackWidgetSync(): () => void {
  if (Platform.OS !== 'ios' || !load()) return () => undefined;
  push();
  void savePhotos();
  const offDaily = useDailyStore.subscribe((s, prev) => {
    if (s.games.trailwords !== prev.games.trailwords) push();
  });
  const app = AppState.addEventListener('change', (state) => {
    if (state === 'active') void savePhotos();
    if (state === 'background') {
      last = '';
      push();
    }
  });
  return () => {
    offDaily();
    app.remove();
  };
}
