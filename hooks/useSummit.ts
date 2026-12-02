import { useQuery } from '@tanstack/react-query';
import { Image, type ImageProps } from 'expo-image';
import { useEffect, useMemo } from 'react';

import catalogJson from '@/data/landmarks.json';
import { HERO_PHOTOS } from '@/data/heroPhotos';
import { HERO_PLACES } from '@/data/heroPlaces';
import { useMyProfile } from '@/hooks/useProfile';
import { fetchSummitDay } from '@/lib/dailyRemote';
import { answerIdFor, mergePlaces, placesForDay, toPlace, type Catalog, type Landmark } from '@/lib/landmarks';
import { ANSWER_IDS, DECOYS, DISPLAY_NAMES, dayKey, stateOf, streakFrom, type SummitPlace } from '@/lib/summit';
import { useSummit } from '@/stores/summitStore';

export const summitDayKey = (day: string) => ['summit-day', day] as const;

const CATALOG: readonly Landmark[] = (catalogJson as Catalog).landmarks;
const SCHEDULE = (catalogJson as Catalog).schedule;
const BY_ID = new Map(CATALOG.map((l) => [l.id, l]));

/** The original 20 mountains: the answers before the landmark list took over. */
export const LEGACY_ANSWERS: readonly SummitPlace[] = HERO_PLACES.filter((p) => (ANSWER_IDS as readonly string[]).includes(p.id)).map((p) => ({
  id: p.id,
  name: DISPLAY_NAMES[p.id] ?? p.name,
  elevationM: p.elevationM,
  region: p.region,
  country: p.country,
  kind: p.kind === 'trail' || p.kind === 'trek' ? 'trail' : 'mountain',
}));

const MERGED = mergePlaces(CATALOG.map(toPlace), [...LEGACY_ANSWERS, ...DECOYS]);

/** Every place you can guess, A to Z, each name once. */
export const SUMMIT_PLACES: readonly SummitPlace[] = MERGED.searchable;

/** Every place by id, old ids included, so past guesses still show. */
export const PLACE_BY_ID: ReadonlyMap<string, SummitPlace> = MERGED.all;

/** The guess list for a day whose answer is `answerId`. */
export function summitPlacesFor(answerId: string): readonly SummitPlace[] {
  return placesForDay(MERGED.searchable, MERGED.all, answerId);
}

export function summitAnswerId(day: string): string {
  return answerIdFor(day, CATALOG, LEGACY_ANSWERS, SCHEDULE);
}

/** The bundled photo when there is one (works offline), else the hosted one. */
export function summitPhoto(id: string): ImageProps['source'] {
  return HERO_PHOTOS[id] ?? (BY_ID.get(id) ? { uri: BY_ID.get(id)!.photo.url } : undefined);
}

export interface SummitCredit {
  author: string;
  licence: string;
  page: string;
}

/** Who took the photo and under what licence, shown once the game is over. */
export function summitCredit(id: string): SummitCredit | null {
  if (HERO_PHOTOS[id]) {
    const hero = HERO_PLACES.find((p) => p.id === id);
    return hero ? { author: hero.photoCredit.author, licence: hero.photoCredit.license, page: hero.photoCredit.url } : null;
  }
  const l = BY_ID.get(id);
  return l ? { author: l.photo.author, licence: l.photo.licence, page: l.photo.page } : null;
}

/** A sentence about the place, name blanked by the catalog build. */
export function summitFact(id: string): string | null {
  return BY_ID.get(id)?.clue ?? HERO_PLACES.find((p) => p.id === id)?.fact ?? null;
}

/** Today's place, your guesses, how it's going and your streak. */
export function useTodaySummit(dayOverride?: string) {
  const today = dayOverride ?? dayKey(new Date());
  const games = useSummit((s) => s.games);
  const pinned = useSummit((s) => s.answers);
  const shared = useSummit((s) => s.shared[today] === true);
  return useMemo(() => {
    const answerOf = (day: string) => pinned[day] ?? summitAnswerId(day);
    const answer = PLACE_BY_ID.get(answerOf(today)) ?? SUMMIT_PLACES[0]!;
    const places = summitPlacesFor(answer.id);
    const guesses = games[today] ?? [];
    const state = stateOf(guesses, answer.id);
    const wonDays = Object.entries(games)
      .filter(([day, g]) => g.includes(answerOf(day)))
      .map(([day]) => day);
    return { today, answer, places, guesses, state, shared, streak: streakFrom(wonDays, today) };
  }, [games, pinned, shared, today]);
}

/**
 * Fetch the next few days' photos while online, so a day with no signal
 * still has its photo. Hosted photos only; bundled ones are already here.
 */
export function usePrefetchSummit(days = 3) {
  useEffect(() => {
    const urls: string[] = [];
    const now = new Date();
    for (let i = 0; i <= days; i++) {
      const id = summitAnswerId(dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)));
      const l = BY_ID.get(id);
      if (l && !HERO_PHOTOS[id]) urls.push(l.photo.url);
    }
    if (urls.length) void Image.prefetch(urls, 'disk').catch(() => false);
  }, [days]);
}

/** Friends' shared scores for a day (and yours), for the feed card and the result screen. */
export function useSummitDay(day: string) {
  const { session } = useMyProfile();
  return useQuery({
    queryKey: summitDayKey(day),
    queryFn: () => fetchSummitDay(day),
    enabled: Boolean(session),
    staleTime: 60_000,
  });
}
