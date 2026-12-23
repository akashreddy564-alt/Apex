/** The message that tells someone at home where you're going and when you'll be back. Pure. */
export interface HikePlan {
  trail: string;
  region: string;
  /** "21.1 mi, 6,644 ft of climb", or null when the trail's numbers aren't known. */
  numbers: string | null;
  start: Date;
  /** Walking time only; null when it isn't known. */
  walkingSeconds: number | null;
  trailhead: { lat: number; lon: number } | null;
  /** Set by the hiker when the walking time isn't known. */
  backBy?: Date | null;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function timeOfDay(date: Date): string {
  const h = date.getHours();
  return `${((h + 11) % 12) + 1}:${String(date.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

export function dayAndTime(date: Date): string {
  return `${DAYS[date.getDay()]}, ${MONTHS[date.getMonth()]} ${date.getDate()}, ${timeOfDay(date)}`;
}

/** Start plus walking time, up to the next quarter hour. */
export function expectedFinish(start: Date, walkingSeconds: number | null): Date | null {
  if (!walkingSeconds || walkingSeconds <= 0) return null;
  const quarter = 15 * 60_000;
  return new Date(Math.ceil((start.getTime() + walkingSeconds * 1000) / quarter) * quarter);
}

/** `minutes` after midnight, `offset` days from `now`. Local time, so a clock change can't shift it. */
export function startOn(now: Date, offset: number, minutes: number): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, Math.floor(minutes / 60), minutes % 60);
}

export function planMessage(plan: HikePlan): string {
  const finish = expectedFinish(plan.start, plan.walkingSeconds);
  const lines = [
    `My hiking plan: ${plan.trail}, ${plan.region}`,
    `Start: ${dayAndTime(plan.start)}`,
    finish ? `Expected finish: about ${dayAndTime(finish)}, plus breaks` : plan.backBy ? `Back by: ${dayAndTime(plan.backBy)}` : null,
    plan.numbers ? `Distance: ${plan.numbers}` : null,
    plan.trailhead
      ? `Trailhead: https://www.google.com/maps/search/?api=1&query=${plan.trailhead.lat.toFixed(5)},${plan.trailhead.lon.toFixed(5)}`
      : null,
    'I’ll message you when I’m back. If I’m late and you can’t reach me, call 911 and share this plan.',
  ];
  return lines.filter((line): line is string => line !== null).join('\n');
}
