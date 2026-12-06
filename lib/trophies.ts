/**
 * Challenge trophies. Finish a monthly challenge you joined and its trophy is
 * yours for good. Worked out from the challenges you joined and the hikes on
 * this phone, so nothing new is stored. Pure, so node tests can run it.
 */
import {
  challengeAmount,
  challengeFraction,
  monthChallenges,
  parseChallengeKey,
  type Challenge,
  type ChallengeLog,
} from './challenges.ts';

export interface Trophy {
  challenge: Challenge;
  earned: boolean;
  /** 0–1 toward it. */
  fraction: number;
}

/** "DEC '26" for the medal's ribbon. */
export function trophyLabel(challenge: Challenge): string {
  return `${challenge.month.slice(0, 3).toUpperCase()} '${String(challenge.start.getFullYear()).slice(2)}`;
}

/**
 * The trophy case: every joined challenge you finished (newest first), then
 * this month's still in reach, locked. A finished challenge you never joined
 * doesn't count: joining is the promise.
 */
export function trophyCase(joined: Iterable<string>, logs: readonly ChallengeLog[], now: Date = new Date()): Trophy[] {
  const joinedKeys = new Set(joined);
  const earned: Trophy[] = [];
  for (const key of joinedKeys) {
    const challenge = parseChallengeKey(key);
    if (!challenge) continue;
    const fraction = Math.min(1, challengeFraction(challenge, challengeAmount(challenge, logs)));
    if (fraction >= 1) earned.push({ challenge, earned: true, fraction: 1 });
  }
  earned.sort((a, b) => b.challenge.start.getTime() - a.challenge.start.getTime() || a.challenge.metric.localeCompare(b.challenge.metric));
  const have = new Set(earned.map((t) => t.challenge.key));
  const locked = monthChallenges(now)
    .filter((c) => !have.has(c.key))
    .map((challenge) => ({ challenge, earned: false, fraction: Math.min(1, challengeFraction(challenge, challengeAmount(challenge, logs))) }));
  return [...earned, ...locked];
}
