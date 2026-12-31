import { formatRankScore, type Bucket } from './ranking.ts';

export type BucketShortLabel = 'Loved' | 'Fine' | 'Nope';

export const SHORT_LABELS: Record<Bucket, BucketShortLabel> = {
  loved: 'Loved',
  fine: 'Fine',
  disliked: 'Nope',
};

export interface ScoreBadgeContent {
  /** Two-decimal score. */
  value: string;
  label: BucketShortLabel;
  tone: Bucket;
}

/** What a score badge shows: always the score, from a hiker's first ranked hike. */
export function scoreBadgeContent(bucket: Bucket, score: number): ScoreBadgeContent {
  return {
    value: formatRankScore(score),
    label: SHORT_LABELS[bucket],
    tone: bucket,
  };
}
