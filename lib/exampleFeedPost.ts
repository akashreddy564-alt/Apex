import { CATALOG_TRAILS } from '@/lib/catalog';
import type { FeedPost } from '@/lib/postRules';

/** Emerald Lake, Rocky Mountain: short, well known, and its line is on the phone. */
const TRAIL_ID = '5cca20ac-16a2-46b9-b597-30a29c08c477';
const DAY_MS = 86_400_000;

/** The post onboarding shows as an example. Never sent or saved anywhere. */
export function exampleFeedPost(now: number = Date.now()): FeedPost | null {
  const trail = CATALOG_TRAILS.find((t) => t.id === TRAIL_ID);
  if (!trail) return null;
  const when = new Date(now - DAY_MS).toISOString();
  return {
    id: 'example',
    // No id: there's no account to look a photo or a badge up for.
    authorId: '',
    username: 'you',
    displayName: 'You',
    trailId: trail.id,
    trailName: trail.name,
    // The nearest town: short enough that the day after it isn't cut off.
    region: 'Estes Park, CO',
    bucket: 'loved',
    score: 9.2,
    bucketSize: 6,
    hikedAt: when,
    isPast: false,
    batchCount: 1,
    batchTrailNames: [],
    postedAt: when,
    durationSeconds: 6720,
    distanceKm: 5.1,
    elevationGainM: 213,
    notes: 'Three lakes in one morning. Start early, the lot fills by 7.',
    photos: [],
    route: trail.path.coordinates.map(([lon, lat]) => [lon, lat] as [number, number]),
    likeCount: 0,
    commentCount: 0,
    liked: false,
    isMine: true,
    terrain: [],
    conditions: [],
    gear: [],
    companions: [],
    listRank: null,
    listSize: null,
    aboveTrailName: null,
    belowTrailName: null,
  };
}
