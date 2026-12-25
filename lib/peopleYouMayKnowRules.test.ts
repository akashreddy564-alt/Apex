import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapSuggestion, suggestionReason, visibleSuggestions, type Suggestion } from './peopleYouMayKnowRules.ts';

const row = {
  id: 'u9',
  username: 'jordan',
  display_name: 'Jordan Lee',
  avatar_path: null,
  mutuals: 3,
  mutual_names: ['Maya Chen', 'Sam Ortiz'],
  follows_me: false,
};

describe('people you may know', () => {
  it('maps a server row', () => {
    const s = mapSuggestion(row) as Suggestion;
    assert.equal(s.displayName, 'Jordan Lee');
    assert.equal(s.mutuals, 3);
    assert.deepEqual(s.mutualNames, ['Maya Chen', 'Sam Ortiz']);
    assert.equal(mapSuggestion({ ...row, id: null }), null);
  });

  it('says who connects you', () => {
    const s = mapSuggestion(row) as Suggestion;
    assert.equal(suggestionReason(s), 'Followed by Maya + 2 others');
    assert.equal(suggestionReason({ ...s, mutuals: 2 }), 'Followed by Maya + 1 other');
    assert.equal(suggestionReason({ ...s, mutuals: 1, mutualNames: ['Maya Chen'] }), 'Followed by Maya');
  });

  it('falls back to follows you, then a plain line', () => {
    const s = mapSuggestion({ ...row, mutuals: 0, mutual_names: [] }) as Suggestion;
    assert.equal(suggestionReason({ ...s, followsMe: true }), 'Follows you');
    assert.equal(suggestionReason(s), 'Suggested for you');
  });

  it('hides dismissed people', () => {
    const s = mapSuggestion(row) as Suggestion;
    const t = { ...s, id: 'u10' };
    assert.deepEqual(visibleSuggestions([s, t], new Set(['u9'])).map((x) => x.id), ['u10']);
  });
  it('says why for each 054 reason', () => {
    const base = mapSuggestion({ ...row, mutuals: 0, mutual_names: [] }) as Suggestion;
    const as = (reason: string, reason_name: string | null = null) =>
      suggestionReason(mapSuggestion({ ...row, mutuals: 0, mutual_names: [], reason, reason_name }) as Suggestion);
    assert.equal(base.kind, null);
    assert.equal(as('invite'), 'Invited you');
    assert.equal(as('contact'), 'In your contacts');
    assert.equal(as('follows_you'), 'Follows you');
    assert.equal(as('group', 'Sunday Summits'), 'In Sunday Summits');
    assert.equal(as('group'), 'In your group');
    assert.equal(as('followers'), 'Your followers follow them');
    assert.equal(as('popular'), 'Popular on Apex');
    assert.equal(as('school', 'Georgia Tech'), 'Also at Georgia Tech');
    assert.equal(as('school'), 'At your school or work');
    assert.equal(as('active'), 'Shares their hikes');
    assert.equal(as('new'), 'New on Apex');
    assert.equal(as('nonsense'), 'Suggested for you');
    // A popular hiker your follows follow says so.
    const pop = mapSuggestion({ ...row, reason: 'popular' }) as Suggestion;
    assert.equal(suggestionReason(pop), 'Followed by Maya + 2 others');
  });
});
