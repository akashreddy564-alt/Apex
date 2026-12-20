import { requireOptionalNativeModule } from 'expo';
import { AppState, Platform } from 'react-native';

import type { InfiniteData } from '@tanstack/react-query';

import type { FeedPost } from '@/lib/postRules';
import { queryClient } from '@/lib/queryClient';
import { friendLine, weekWidgetTimeline, type WeekMood, type WeekWidgetProps } from '@/lib/weekWidget';
import { ensureWidgetImage, widgetImagePath } from '@/lib/widgetImages';
import { plistSafe } from '@/lib/widgetProps';
import { useGoal } from '@/stores/goalStore';
import { useTrailCache } from '@/stores/trailCache';

type Widget = import('expo-widgets').Widget<WeekWidgetProps>;

let widget: Widget | null | undefined;

/** The widget, or null on Android, web, and builds made before it existed (loading it there throws). */
function load(): Widget | null {
  if (widget !== undefined) return widget;
  widget = null;
  if (Platform.OS !== 'ios' || !requireOptionalNativeModule('ExpoWidgets')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    widget = (require('@/widgets/WeekRing') as { default: Widget }).default;
  } catch {
    widget = null;
  }
  return widget;
}

const GOATS: Record<WeekMood, number> = {
  /* eslint-disable @typescript-eslint/no-require-imports */
  proud: require('@/assets/widgets/goat-proud.png') as number,
  ready: require('@/assets/widgets/goat-ready.png') as number,
  nudge: require('@/assets/widgets/goat-nudge.png') as number,
  /* eslint-enable @typescript-eslint/no-require-imports */
};
const goatName = (mood: WeekMood) => `goat-${mood}.png`;

/** Hike posts in the cached following feed, whichever account it's for. */
function cachedPosts(): FeedPost[] {
  return queryClient
    .getQueriesData<InfiniteData<FeedPost[]>>({ queryKey: ['feed'] })
    .flatMap(([, data]) => data?.pages.flat() ?? []);
}

let last = '';

function push(): void {
  const w = load();
  if (!w) return;
  const { metric, target } = useGoal.getState();
  const now = new Date();
  const entries = weekWidgetTimeline(useTrailCache.getState().logs, { metric, target }, now, {
    friend: friendLine(cachedPosts(), now),
    goatFor: (mood) => widgetImagePath(goatName(mood)),
  });
  // Only reload the widget when what it shows changed; reloads are budgeted by iOS.
  const key = JSON.stringify(entries.map((e) => e.props));
  if (key === last) return;
  last = key;
  try {
    w.updateTimeline(entries.map((e) => ({ date: e.date, props: plistSafe(e.props) })));
  } catch {
    // Widget extension missing or the system declined; the app carries on.
  }
}

/**
 * Keeps the Week ring widget current: when hikes or the goal change, and as
 * the app goes to the background. Returns a stop function.
 */
export function startWeekWidgetSync(): () => void {
  if (Platform.OS !== 'ios') return () => undefined;
  push();
  void Promise.all((Object.keys(GOATS) as WeekMood[]).map((m) => ensureWidgetImage(goatName(m), GOATS[m]))).then(push);
  const offFeed = queryClient.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' && event.query.queryKey[0] === 'feed') push();
  });
  const offLogs = useTrailCache.subscribe((s, prev) => {
    if (s.logs !== prev.logs) push();
  });
  const offGoal = useGoal.subscribe((s, prev) => {
    if (s.metric !== prev.metric || s.target !== prev.target) push();
  });
  const app = AppState.addEventListener('change', (state) => {
    if (state === 'background') {
      last = '';
      push();
    }
  });
  return () => {
    offFeed();
    offLogs();
    offGoal();
    app.remove();
  };
}
