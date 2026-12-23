/**
 * What the Switchback widget shows, worked out on the phone. Each day's
 * landmark is fixed by its date, so the app hands the widget a week at once:
 * today as it stands, then a fresh puzzle at each of the next six midnights.
 * Pure.
 */

import { LANDMARK_PHOTOS, type LandmarkPhoto } from '../data/landmarkPhotos.ts';
import { dateKey, switchbackNumber } from './daily/date.ts';
import { hashDate } from './daily/random.ts';
import { visibleStreak, type GameRecord } from './daily/record.ts';
import { formatTime, WORD_COUNT } from './trailwords/puzzle.ts';

export interface SwitchbackWidgetProps {
  /** "2026-12-20" */
  day: string;
  /** The puzzle number, as on the Home card. */
  number: number;
  /** "Half Dome" */
  place: string;
  /** file:// URI of the saved photo, or null before it's saved. */
  photo: string | null;
  solved: boolean;
  /** "0:17" once solved. */
  time: string | null;
  /** Days in a row; 0 hides it. */
  streak: number;
  /** Words hidden in each puzzle. */
  words: number;
}

export interface SwitchbackEntry {
  date: Date;
  props: SwitchbackWidgetProps;
}

/** The day's backdrop: one of the 265 landmarks, the same on every phone. */
export function landmarkFor(day: string): LandmarkPhoto {
  return LANDMARK_PHOTOS[hashDate(`trailwords-photo:${day}`) % LANDMARK_PHOTOS.length]!;
}

/** The file name a day's photo is saved under. */
export function switchbackPhotoName(day: string): string {
  return `sb-${day}.jpg`;
}

function propsFor(record: GameRecord, day: string, photo: string | null): SwitchbackWidgetProps {
  const seconds = record.days[day];
  const solved = seconds != null;
  return {
    day,
    number: switchbackNumber(day),
    place: landmarkFor(day).name,
    photo,
    solved,
    time: solved ? formatTime(seconds) : null,
    streak: visibleStreak(record, day),
    words: WORD_COUNT,
  };
}

/** Now, then each of the next six local midnights. */
export function switchbackTimeline(record: GameRecord, now: Date, photoFor: (day: string) => string | null): SwitchbackEntry[] {
  const entries: SwitchbackEntry[] = [];
  for (let i = 0; i < 7; i++) {
    const date = i === 0 ? now : new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const day = dateKey(date);
    entries.push({ date, props: propsFor(record, day, photoFor(day)) });
  }
  return entries;
}
