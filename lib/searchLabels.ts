/**
 * The words the search screen puts around its results. Pure, so node tests
 * run it.
 */
import { cutText } from './cutText.ts';
import { isNamed, type SearchPlace } from './searchPlaces.ts';
import { parseSearch } from './searchText.ts';
import { containing, FOREIGN_NOTE, isGeneralNote, startingWith, type TrailHit } from './trailSearchRules.ts';
import type { SearchResult } from './trailSearch.ts';

export const QUERY_MAX = 60;
/** Trails within 10 miles of the hiker, and those further out. */
export const CLOSE_TITLE = 'Close by';
export const DRIVE_TITLE = 'Worth the drive';

/** Text from a link: the first value, trimmed, at most 60 characters. */
export function cleanQuery(param: string | string[] | undefined): string {
  const text = Array.isArray(param) ? param[0] : param;
  return cutText((text ?? '').trim(), QUERY_MAX).trim();
}

/**
 * `Trails named “Denver”`: as typed, without the state or filler words when the
 * rest is in one piece. A state that is part of the name stays ("Mount
 * Washington"). "Matching" when one of the trails has another name: the server
 * also finds misspelled names and trails in a town of that name.
 */
export function namedHeading(text: string, nearMe: boolean, named: TrailHit[] = [], place: SearchPlace | null = null): string {
  const whole = text.replace(/\s+/g, ' ').trim();
  const { full, typed, bare } = parseSearch(whole);
  const stateInName = place ? isNamed(place, full) : containing([full], named).length > 0;
  const name = nearMe ? '' : stateInName ? full : typed;
  const word = nearMe || containing([name, bare], named).length === named.length ? 'named' : 'matching';
  // Same length as `whole`, so a position in one is a position in the other.
  const at = name ? whole.toLowerCase().replace(/[‘’ʼ]/g, "'").indexOf(name) : -1;
  return `Trails ${word} “${at < 0 ? whole : whole.slice(at, at + name.length)}”`;
}

/** An area with no trails is said beside that area; the other notes go above the results. */
export function splitNotes(notes: string[]): { general: string[]; empty: string[] } {
  return { general: notes.filter(isGeneralNote), empty: notes.filter((note) => !isGeneralNote(note)) };
}

const count = (n: number, word: string) => (n > 0 ? `${n} ${n === 1 ? word : `${word}s`}.` : '');

const NOTHING = 'No trails match. Try a nearby town, or Near me. You can still name it when you log the hike.';
/** Two letters only look up places. */
const TOO_SHORT = 'Keep typing to search trails.';
const MIN_TRAIL_LETTERS = 3;

export interface ResultView {
  /** Above the results. */
  notes: string[];
  /** Why the area shows no trails. */
  emptyNotes: string[];
  /** Over the trails of a place, or near the hiker. Null without either. */
  heading: string | null;
  knownTitle: string;
  moreTitle: string | null;
  /** "Colorado Trail" is the state and a trail: the trails whose name starts with it, shown above the state's. */
  namedFirst: TrailHit[];
  namedFirstTitle: string;
  /** The other trails found by name, last. */
  named: TrailHit[];
  namedTitle: string | null;
  /** The area's trails, or the lack of them, are known, so chips make sense. */
  answered: boolean;
  /** What didn't load, to try again. */
  failure: string | null;
  nothing: string | null;
  /** For a screen reader: "Denver, CO. 14 trails." */
  spoken: string;
}

function failureOf({ status, place, nearMe, areaDown }: SearchResult): string | null {
  if (status === 'offline') return null;
  if (areaDown && place) return `Couldn’t load trails ${place.kind === 'state' ? 'in' : 'near'} ${place.label}.`;
  if (areaDown && nearMe) return 'Couldn’t load trails near you.';
  return status === 'failed' ? 'Couldn’t search.' : null;
}

/** The headings and sentences for a result. `kept`: the place's heading before a chip changed the list. */
export function describeResult(text: string, result: SearchResult, kept: string | null = null): ResultView {
  const { status, place, nearMe, best, yours, known, more, suggestions } = result;
  const namedFirst = place?.kind === 'state' ? startingWith(text, result.named) : [];
  const named = result.named.filter((hit) => !namedFirst.includes(hit));
  const { general, empty: emptyNotes } = splitNotes(result.notes);
  const trails = yours.length + (best ? 1 : 0) + known.length + more.length + result.named.length;
  const offline = status === 'offline';
  const answered = known.length + more.length + emptyNotes.length > 0;
  const state = place?.kind === 'state';

  let heading: string | null = null;
  if (!offline && status !== 'needs-location') {
    // Nothing well known there: the heading says what the list is.
    if (place && kept) heading = kept;
    else if (place) heading = !state && answered && known.length === 0 ? `Trails near ${place.label}` : place.label;
    else if (nearMe) heading = 'Near you';
  }
  const failure = failureOf(result);
  const unanswered = status === 'ready' && !failure && trails + suggestions.length + emptyNotes.length === 0 && !general.includes(FOREIGN_NOTE);
  const nothing = !unanswered ? null : text.trim().length < MIN_TRAIL_LETTERS ? TOO_SHORT : NOTHING;
  const offlineNote = trails > 0 ? 'You’re offline. Showing saved trails.' : 'You’re offline. No saved trails match.';
  const notes = offline ? [offlineNote, ...general] : general;

  return {
    notes,
    emptyNotes,
    heading,
    knownTitle: result.mixed ? CLOSE_TITLE : state ? 'Well known' : 'Well known nearby',
    moreTitle: result.mixed ? DRIVE_TITLE : known.length === 0 ? null : state ? 'More trails' : 'More trails nearby',
    namedFirst,
    namedFirstTitle: `Trails named “${text.replace(/\s+/g, ' ').trim()}”`,
    named,
    // Without an answer these are saved trails, and can be nearby ones rather than matches. Offline, a note says so.
    namedTitle: offline ? null : status === 'failed' ? 'Saved trails' : namedHeading(text, nearMe, named, place),
    answered,
    failure,
    nothing,
    spoken: [
      heading && `${heading}.`,
      count(trails, 'trail'),
      trails === 0 && count(suggestions.length, 'place'),
      ...notes,
      ...emptyNotes,
      failure,
      nothing,
    ].filter(Boolean).join(' '),
  };
}
