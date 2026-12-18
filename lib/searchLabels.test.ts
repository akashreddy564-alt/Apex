import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cleanQuery, describeResult, namedHeading, splitNotes } from './searchLabels.ts';
import type { SearchResult } from './trailSearch.ts';

describe('namedHeading', () => {
  const heading = (text: string) => namedHeading(text, false);
  it('quotes the name as it was typed', () => {
    assert.equal(heading('Denver'), 'Trails named “Denver”');
    assert.equal(heading('  Twin   Falls '), 'Trails named “Twin Falls”');
  });
  it('leaves out the state, filler and words Apex can’t answer', () => {
    assert.equal(heading('Boulder, CO'), 'Trails named “Boulder”');
    assert.equal(heading('Atlanta trails'), 'Trails named “Atlanta”');
    assert.equal(heading('dog friendly hikes Denver'), 'Trails named “Denver”');
  });
  it('keeps words that may be part of the name', () => {
    assert.equal(heading('Chicago Lakes'), 'Trails named “Chicago Lakes”');
  });
  it('keeps the whole text when the pieces aren’t side by side, or near the hiker', () => {
    assert.equal(heading('St. Mary’s, Glacier'), 'Trails named “St. Mary’s, Glacier”');
    assert.equal(namedHeading('Lake Trail', true), 'Trails named “Lake Trail”');
  });
  const named = (...names: string[]) =>
    names.map((name) => ({ id: name, name, region: '', tag: null, wellKnown: false, point: null, awayM: null }));
  it('keeps a state that is part of the name', () => {
    const place = { id: 'w', name: 'Mount Washington', label: 'Mount Washington, NH', kind: 'outdoors', state: 'NH', point: null, languages: 30 } as const;
    assert.equal(namedHeading('Mount Washington', false, [], place), 'Trails named “Mount Washington”');
    assert.equal(namedHeading('Mount Washington', false, named('Mount Washington Trail')), 'Trails named “Mount Washington”');
    assert.equal(namedHeading('Boulder Colorado', false, named('Boulder Loop'), { ...place, name: 'Boulder' }), 'Trails named “Boulder”');
  });
  it('doesn’t say "named" over trails of another name: a typo, or a match on the town', () => {
    assert.equal(namedHeading('Biestadt Lake', false, named('Bierstadt Lake Trail')), 'Trails matching “Biestadt Lake”');
    assert.equal(namedHeading('Morrison', false, named('Mount Morrison Trail', 'Bear Creek Trail')), 'Trails matching “Morrison”');
    assert.equal(namedHeading('Morrison', false, named('Mount Morrison Trail')), 'Trails named “Morrison”');
  });
});

describe('splitNotes', () => {
  it('tells an empty area from what Apex can’t answer', () => {
    const dogs = 'Apex doesn’t know which trails allow dogs yet.';
    assert.deepEqual(splitNotes([dogs, 'No lake trails within 60 miles.']), {
      general: [dogs], empty: ['No lake trails within 60 miles.'],
    });
    assert.deepEqual(splitNotes(['Apex covers US trails for now.']), { general: ['Apex covers US trails for now.'], empty: [] });
  });
});

describe('describeResult', () => {
  const hit = { id: 'a', name: 'A', region: '', tag: null, wellKnown: false, point: null, awayM: null };
  const denver = { id: 'd', name: 'Denver', label: 'Denver, CO', kind: 'town', state: 'CO', point: null, languages: 0 } as const;
  const base: SearchResult = {
    status: 'ready', place: null, nearMe: false, also: [], suggestions: [], preview: null,
    yours: [], best: null, known: [], more: [], named: [], notes: [], asked: {}, areaDown: false,
  };
  const view = (over: Partial<SearchResult>, text = 'Denver') => describeResult(text, { ...base, ...over });

  it('a state typed as a trail: trails whose name starts with it go above the state', () => {
    const colorado = { ...denver, id: 's', name: 'Colorado', label: 'Colorado', kind: 'state' } as const;
    const trail = (name: string) => ({ ...hit, id: name, name });
    const one = trail('Colorado Trail (Segment 1)');
    const river = trail('Colorado River Trail');
    const old = trail('Old Colorado Trail');
    const state = { place: colorado, known: [hit], named: [river, one, old] };
    const first = view(state, 'Colorado  trail');
    assert.deepEqual([first.namedFirst, first.namedFirstTitle, first.named], [[one], 'Trails named “Colorado trail”', [river, old]]);
    assert.equal(first.namedTitle, 'Trails named “Colorado”');
    for (const text of ['Colorado trails', 'Colorado', 'trails in Colorado']) assert.deepEqual([view(state, text).namedFirst, view(state, text).named], [[], state.named], text);
    assert.deepEqual(view({ ...state, place: denver }, 'Colorado Trail').namedFirst, []);
  });

  it('heads a place by its name, or by what the list is', () => {
    assert.equal(view({ place: denver, known: [hit] }).heading, 'Denver, CO');
    assert.equal(view({ place: denver, more: [hit] }).heading, 'Trails near Denver, CO');
    assert.equal(view({ place: denver, status: 'failed' }).heading, 'Denver, CO');
    assert.equal(view({ nearMe: true, more: [hit] }).heading, 'Near you');
    assert.equal(view({ nearMe: true, status: 'needs-location' }).heading, null);
  });
  it('offers chips once the area has answered', () => {
    assert.equal(view({ place: denver, named: [hit] }).answered, false);
    assert.equal(view({ place: denver, notes: ['No lake trails within 60 miles.'] }).answered, true);
  });
  it('says nothing matches only when nothing else explains it', () => {
    assert.match(view({}).nothing ?? '', /^No trails match\./);
    assert.equal(view({}, 'De').nothing, 'Keep typing to search trails.');
    assert.equal(view({ status: 'failed' }).nothing, null);
    assert.equal(view({ suggestions: [denver] }).nothing, null);
    assert.equal(view({ notes: ['Apex covers US trails for now.'] }).nothing, null);
    assert.match(view({ notes: ['Apex doesn’t have parking details yet.'] }).nothing ?? '', /^No trails match/);
  });
  it('says when an area didn’t load, even with trails of that name', () => {
    const colorado = { ...denver, label: 'Colorado', kind: 'state' } as const;
    assert.equal(view({ place: denver, named: [hit], areaDown: true }).failure, 'Couldn’t load trails near Denver, CO.');
    assert.equal(view({ place: colorado, areaDown: true }).failure, 'Couldn’t load trails in Colorado.');
    assert.equal(view({ nearMe: true, status: 'failed', areaDown: true }).failure, 'Couldn’t load trails near you.');
    assert.equal(view({ status: 'failed' }).failure, 'Couldn’t search.');
    assert.equal(view({ place: denver, areaDown: true }).nothing, null);
    assert.equal(view({ place: denver, status: 'offline', areaDown: true }).failure, null);
  });
  it('doesn’t claim saved trails offline when there are none', () => {
    assert.deepEqual(view({ status: 'offline', named: [hit] }).notes, ['You’re offline. Showing saved trails.']);
    assert.deepEqual(view({ status: 'offline' }).notes, ['You’re offline. No saved trails match.']);
  });
  it('sums up for a screen reader', () => {
    assert.equal(view({ place: denver, known: [hit], named: [hit] }).spoken, 'Denver, CO. 2 trails.');
    assert.equal(view({ suggestions: [denver] }).spoken, '1 place.');
    assert.equal(view({ status: 'failed' }).spoken, 'Couldn’t search.');
    // What is left then comes from the phone, and near the hiker it isn't a match of the words.
    assert.equal(view({ status: 'failed', named: [hit] }).namedTitle, 'Saved trails');
    assert.equal(view({ place: denver, notes: ['No lake trails within 60 miles.'] }).spoken, 'Trails near Denver, CO. No lake trails within 60 miles.');
  });
});

describe('cleanQuery', () => {
  it('takes the first of an array, trims and caps at 60', () => {
    assert.equal(cleanQuery([' Denver ', 'Boulder']), 'Denver');
    assert.equal(cleanQuery('a'.repeat(80)).length, 60);
    assert.equal(cleanQuery(`${'x'.repeat(59)}🏔️`), 'x'.repeat(59));
    assert.equal(cleanQuery(undefined), '');
    assert.equal(cleanQuery([]), '');
  });
});
