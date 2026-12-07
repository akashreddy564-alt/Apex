/** "People you may know" on Social: rows from people_you_may_know (041), and why each is suggested. */

export interface Suggestion {
  id: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
  mutuals: number;
  mutualNames: string[];
  followsMe: boolean;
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
  };
}

const first = (name: string) => name.split(/\s+/)[0] || name;

/** One short line under the name: who connects you, or that they follow you. */
export function suggestionReason(s: Suggestion): string {
  if (s.mutuals > 0 && s.mutualNames.length > 0) {
    const named = first(s.mutualNames[0]!);
    const others = s.mutuals - 1;
    if (others <= 0) return `Followed by ${named}`;
    return `Followed by ${named} + ${others} ${others === 1 ? 'other' : 'others'}`;
  }
  if (s.followsMe) return 'Follows you';
  return 'Suggested for you';
}

/** Drops the ones you dismissed, keeping the server's order. */
export function visibleSuggestions(all: readonly Suggestion[], dismissed: ReadonlySet<string>): Suggestion[] {
  return all.filter((s) => !dismissed.has(s.id));
}
