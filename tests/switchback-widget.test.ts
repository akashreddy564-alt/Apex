import { LANDMARK_PHOTOS } from '@/data/landmarkPhotos';
import { switchbackNumber } from '@/lib/daily/date';
import { hashDate } from '@/lib/daily/random';
import { emptyRecord, visibleStreak, type GameRecord } from '@/lib/daily/record';
import { landmarkFor, switchbackTimeline } from '@/lib/switchbackWidget';

const solvedToday: GameRecord = {
  ...emptyRecord(),
  currentStreak: 4,
  maxStreak: 4,
  lastSolved: '2026-12-20',
  solved: 9,
  days: { '2026-12-20': 17 },
};

// 3:15 pm local on Dec 20.
const now = new Date(2026, 11, 20, 15, 15);
const photo = (day: string) => `file:///w/sb-${day}.jpg`;

test('landmarkFor picks the same photo the Home card always showed', () => {
  const before = LANDMARK_PHOTOS[hashDate('trailwords-photo:2026-12-20') % LANDMARK_PHOTOS.length]!;
  expect(landmarkFor('2026-12-20')).toBe(before);
});

test('today, solved in 17 seconds', () => {
  const [today] = switchbackTimeline(solvedToday, now, photo);
  expect(today!.date).toBe(now);
  expect(today!.props).toEqual({
    day: '2026-12-20',
    number: switchbackNumber('2026-12-20'),
    place: landmarkFor('2026-12-20').name,
    photo: 'file:///w/sb-2026-12-20.jpg',
    solved: true,
    time: '0:17',
    streak: 4,
    words: 8,
  });
});

test('seven entries, each later one at a local midnight with a fresh puzzle', () => {
  const entries = switchbackTimeline(solvedToday, now, photo);
  expect(entries).toHaveLength(7);
  const tomorrow = entries[1]!;
  expect(tomorrow.date).toEqual(new Date(2026, 11, 21, 0, 0, 0, 0));
  expect(tomorrow.props).toMatchObject({
    day: '2026-12-21',
    place: landmarkFor('2026-12-21').name,
    solved: false,
    time: null,
    streak: visibleStreak(solvedToday, '2026-12-21'),
  });
  expect(entries[2]!.props.streak).toBe(0);
  expect(entries[6]!.props.day).toBe('2026-12-26');
});

test('an unsolved day and a missing photo', () => {
  const [today] = switchbackTimeline(emptyRecord(), now, () => null);
  expect(today!.props).toMatchObject({ solved: false, time: null, streak: 0, photo: null });
});
