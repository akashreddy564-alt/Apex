import type { FeedPost } from '@/lib/postRules';
import { friendLine, weekMood, weekWidgetTimeline } from '@/lib/weekWidget';
import type { GoalLog, WeeklyGoal } from '@/lib/weeklyGoal';

const MI = 1.609344;
const tenMiles: WeeklyGoal = { metric: 'distance', target: 10 * MI };
const log = (at: Date, miles: number): GoalLog => ({ trail_id: 't', created_at: at.toISOString(), distance_km: miles * MI });
const goat = (mood: string) => `file:///w/goat-${mood}.png`;

// Week of Mon Dec 21, 2026.
const tue = new Date(2026, 11, 22, 18);
const thu = new Date(2026, 11, 24, 9);
const sat = new Date(2026, 11, 26, 9);
const sun = new Date(2026, 11, 27, 9);

function at(now: Date, logs: GoalLog[]) {
  return weekWidgetTimeline(logs, tenMiles, now, { friend: null, goatFor: goat })[0]!.props;
}

test('goal met: proud, with the streak', () => {
  const p = at(tue, [log(new Date(2026, 11, 21, 10), 11)]);
  expect(p.mood).toBe('proud');
  expect(p.line).toMatch(/^Goal met( · \d+ wk streak)?$/);
  expect(p.goat).toBe('file:///w/goat-proud.png');
});

test('Tuesday, 3 of 10: on track', () => {
  const p = at(tue, [log(new Date(2026, 11, 21, 10), 3)]);
  expect(p.mood).toBe('ready');
  expect(p.line).toBe('7 mi to go · 6 days');
});

test('Saturday, 2 of 10: a nudge', () => {
  const p = at(sat, [log(new Date(2026, 11, 22, 10), 2)]);
  expect(p.mood).toBe('nudge');
  expect(p.line).toBe('8 mi left · 2 days');
});

test('Thursday with no hikes: a nudge', () => {
  expect(at(thu, []).mood).toBe('nudge');
});

test('Sunday says 1 day', () => {
  expect(at(sun, []).line).toBe('10 mi left · 1 day');
});

test('weekMood alone', () => {
  expect(weekMood(1, 0, 7)).toBe('proud');
  expect(weekMood(0.2, 1, 3)).toBe('ready');
  expect(weekMood(0.2, 1, 2)).toBe('nudge');
  expect(weekMood(0, 0, 4)).toBe('nudge');
});

test('an entry now, then one at each midnight up to next Monday', () => {
  const entries = weekWidgetTimeline([], tenMiles, sat, { friend: 'Maya · Mist Trail · 4.1 mi', goatFor: goat });
  expect(entries.map((e) => e.date)).toEqual([sat, new Date(2026, 11, 27), new Date(2026, 11, 28)]);
  expect(entries[2]!.props.line).toBe('10 mi to go · 7 days');
  expect(entries.every((e) => e.props.friend === 'Maya · Mist Trail · 4.1 mi')).toBe(true);
});

const post = (over: Partial<FeedPost>): FeedPost =>
  ({
    id: 'p',
    authorId: 'a',
    username: 'maya_h',
    displayName: 'Maya Hart',
    trailName: 'Mist Trail',
    distanceKm: 4.1 * MI,
    hikedAt: '2026-12-25T16:00:00Z',
    postedAt: '2026-12-25T20:00:00Z',
    isMine: false,
    ...over,
  }) as FeedPost;

test('friend line: newest hike by someone else this past week', () => {
  const now = new Date('2026-12-26T12:00:00Z');
  expect(friendLine([post({}), post({ id: 'q', displayName: 'Sam', postedAt: '2026-12-24T10:00:00Z' })], now)).toBe(
    'Maya · Mist Trail · 4.1 mi',
  );
  expect(friendLine([post({ isMine: true })], now)).toBeNull();
  expect(friendLine([post({ hikedAt: '2026-12-10T10:00:00Z', postedAt: '2026-12-10T12:00:00Z' })], now)).toBeNull();
  expect(friendLine([post({ distanceKm: null, trailName: 'The Enchanted Valley via Graves Creek Trail' })], now)).toBe(
    'Maya · The Enchanted Valley v…',
  );
  expect(friendLine([post({ displayName: '' })], now)).toBe('maya_h · Mist Trail · 4.1 mi');
  expect(friendLine([], now)).toBeNull();
});
