/**
 * "People you may know" on Social: rows from discover_people (054), or
 * people_you_may_know (041) before 054 is applied, and why each is suggested.
 * 055 adds 'contact': someone whose email or number is in your phone.
 * 062 adds 'school' (verified where you are), 'active' (shares hikes) and 'new'.
 */

/** Why the server suggests them (054), strongest first. */
export type SuggestionKind =
  | 'invite'
  | 'contact'
  | 'follows_you'
  | 'school'
  | 'mutual'
  | 'group'
  | 'followers'
  | 'active'
  | 'new'
  | 'popular';

const KINDS = new Set<SuggestionKind>([
  'invite',
  'contact',
  'follows_you',
  'school',
  'mutual',
  'group',
  'followers',
  'active',
  'new',
  'popular',
]);

export interface Suggestion {
  id: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  mutuals: number;
  mutualNames: string[];
  followsMe: boolean;
  /** Null from 041, which has only mutuals and follows-you. */
  kind: SuggestionKind | null;
  /** The group's name for kind 'group', the school or company's for 'school'. */
  kindName: string | null;
}

export function mapSuggestion(row: Record<string, unknown>): Suggestion | null {
  if (typeof row.id !== 'string' || typeof row.username !== 'string') return null;
  return {
    id: row.id,
    username: row.username,
    displayName: typeof row.display_name === 'string' && row.display_name ? row.display_name : row.username,
    avatarPath: typeof row.avatar_path === 'string' ? row.avatar_path : null,
    mutuals: Number(row.mutuals ?? 0) || 0,
    mutualNames: Array.isArray(row.mutual_names) ? row.mutual_names.filter((n): n is string => typeof n === 'string') : [],
    followsMe: row.follows_me === true,
    kind: typeof row.reason === 'string' && KINDS.has(row.reason as SuggestionKind) ? (row.reason as SuggestionKind) : null,
    kindName: typeof row.reason_name === 'string' && row.reason_name.trim() ? row.reason_name.trim() : null,
  };
}

const first = (name: string) => name.split(/\s+/)[0] || name;

function followedBy(s: Suggestion): string | null {
  if (s.mutuals <= 0 || s.mutualNames.length === 0) return null;
  const named = first(s.mutualNames[0]!);
  const others = s.mutuals - 1;
  if (others <= 0) return `Followed by ${named}`;
  return `Followed by ${named} + ${others} ${others === 1 ? 'other' : 'others'}`;
}

/** One short line under the name: who connects you, or why else they're here. */
export function suggestionReason(s: Suggestion): string {
  switch (s.kind) {
    case 'invite':
      return 'Invited you';
    case 'contact':
      return 'In your contacts';
    case 'follows_you':
      return 'Follows you';
    case 'group':
      return s.kindName ? `In ${s.kindName}` : 'In your group';
    case 'school':
      return s.kindName ? `Also at ${s.kindName}` : 'At your school or work';
    case 'followers':
      return 'Your followers follow them';
    case 'active':
      return followedBy(s) ?? 'Shares their hikes';
    case 'new':
      return 'New on Apex';
    case 'popular':
      return followedBy(s) ?? 'Popular on Apex';
    default:
      break;
  }
  const mutual = followedBy(s);
  if (mutual) return mutual;
  if (s.followsMe) return 'Follows you';
  return 'Suggested for you';
}

/** Drops the ones you dismissed, keeping the server's order. */
export function visibleSuggestions(all: readonly Suggestion[], dismissed: ReadonlySet<string>): Suggestion[] {
  return all.filter((s) => !dismissed.has(s.id));
}
