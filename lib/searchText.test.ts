import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseSearch } from './searchText.ts';

describe('a place or trail name on its own', () => {
  it('Denver', () => {
    const s = parseSearch('Denver');
    assert.equal(s.typed, 'denver');
    assert.equal(s.request, null);
    assert.equal(s.state, null);
    assert.equal(s.wholeState, false);
    assert.deepEqual(s.unsupported, []);
  });
  it('keeps names that hold request words as plain names', () => {
    for (const [text, typed] of [['Twin Falls', 'twin falls'], ['Salt Lake City', 'salt lake city'], ['Hard Labor Creek', 'hard labor creek']]) {
      assert.equal(parseSearch(text).typed, typed);
    }
    assert.equal(parseSearch('Twin Falls').request, null);
    assert.equal(parseSearch('Salt Lake City').request, null);
  });
  it('drops filler at the ends: the place is typed, there is no request', () => {
    for (const text of ['Atlanta trails', 'best hikes in Atlanta']) {
      const s = parseSearch(text);
      assert.equal(s.typed, 'atlanta');
      assert.equal(s.request, null);
    }
  });
});

describe('states', () => {
  it('takes a state after a comma or as a last word', () => {
    for (const text of ['Boulder, CO', 'boulder colorado', 'Boulder,Colorado', 'boulder co']) {
      const s = parseSearch(text);
      assert.equal(s.typed, 'boulder', text);
      assert.equal(s.state, 'CO', text);
      assert.equal(s.wholeState, false, text);
    }
  });
  it('a state alone is the whole search', () => {
    for (const [text, code] of [['Colorado', 'CO'], ['Washington', 'WA'], ['New York', 'NY'], ['best hikes in Utah', 'UT']]) {
      const s = parseSearch(text);
      assert.equal(s.state, code, text);
      assert.equal(s.wholeState, true, text);
      assert.equal(s.request, null, text);
    }
    assert.equal(parseSearch('hikes in new york').typed, 'new york');
  });
  it('keeps state words in full, for names like Mount Washington', () => {
    const mount = parseSearch('Mount Washington');
    assert.deepEqual([mount.full, mount.typed, mount.state], ['mount washington', 'mount', 'WA']);
    const boulder = parseSearch('boulder colorado');
    assert.deepEqual([boulder.full, boulder.typed, boulder.state], ['boulder colorado', 'boulder', 'CO']);
    assert.equal(parseSearch('Boulder, CO').full, 'boulder co');
    assert.equal(parseSearch('Denver').full, 'denver');
    assert.equal(parseSearch('best hikes in Atlanta').full, 'atlanta');
    assert.equal(parseSearch('dog friendly hikes Denver').full, 'denver');
    assert.equal(parseSearch('Colorado').full, 'colorado');
  });
  it('a code after a comma always counts, in any case', () => {
    for (const [text, code] of [['Gary, IN', 'IN'], ['gary, in', 'IN'], ['Portland, OR', 'OR'], ['portland, me', 'ME'],
      ['Columbus, oh', 'OH'], ['Honolulu, HI', 'HI'], ['Tulsa, ok', 'OK']]) {
      const s = parseSearch(text);
      assert.equal(s.state, code, text);
      assert.equal(s.typed, text.split(',')[0].toLowerCase(), text);
    }
  });
  it('capital codes without a comma count, lower-case words do not', () => {
    assert.equal(parseSearch('Portland OR').state, 'OR');
    assert.equal(parseSearch('Gary IN').state, 'IN');
    assert.equal(parseSearch('Gary IN').typed, 'gary');
    assert.equal(parseSearch('portland or').state, null);
    assert.equal(parseSearch('gary in').state, null);
    assert.equal(parseSearch('hikes in').state, null);
    assert.equal(parseSearch('HIKES IN').state, null);
    assert.equal(parseSearch('waterfalls near me').state, null);
    assert.equal(parseSearch('WATERFALLS NEAR ME').state, null);
  });
  it('a lower-case code alone, after in or near, or mid-text is not a state', () => {
    for (const text of ['co', 'co hikes', 'co denver', 'hikes in co', 'trails near wa', 'easy hikes mt', 'hikes in or', 'la']) {
      assert.equal(parseSearch(text).state, null, text);
    }
    const s = parseSearch('hikes in co');
    assert.deepEqual([s.full, s.typed, s.request], ['co', 'co', null]);
  });
  it('a capital code alone, or after in or near, is the whole state', () => {
    for (const [text, code] of [['CO', 'CO'], ['hikes in CO', 'CO'], ['hikes in MT', 'MT'], ['trails in WA', 'WA'], ['Hikes near CO', 'CO'],
      ['best hikes CO', 'CO'], ['CO hikes', 'CO'], ['HIKES IN CO', 'CO'], ['OR', 'OR'], ['IN', 'IN'], ['ME', 'ME'], ['OK', 'OK'], ['HI', 'HI'],
      ['hikes in OR', 'OR'], ['trails near ME', 'ME'], ['Trails Near ME', 'ME'], ['near ME', 'ME'], ['hikes around ME', 'ME'], ['hikes in IN', 'IN'],
      ['trails near OH', 'OH'], ['hikes in OK', 'OK'], ['HIKES IN HI', 'HI']] as const) {
      const s = parseSearch(text);
      assert.deepEqual([s.state, s.wholeState, s.request], [code, true, null], text);
    }
  });
  it('a capital code after request words is their state', () => {
    for (const [text, code, filters] of [['easy hikes MT', 'MT', { effort: 'easier' }], ['waterfalls in CO', 'CO', { feature: 'waterfall' }],
      ['waterfalls near ME', 'ME', { feature: 'waterfall' }], ['lakes in OR', 'OR', { feature: 'lake' }]] as const) {
      const s = parseSearch(text);
      assert.deepEqual([s.state, s.request?.filters, s.request?.place, s.request?.nearMe], [code, filters, null, false], text);
    }
  });
  it('codes that are words need in or near before them, or nothing else', () => {
    for (const text of ['best hikes OK', 'easy hikes ME', 'OK trails', 'hikes IN', 'HIKES IN']) assert.equal(parseSearch(text).state, null, text);
  });
  it('near me in capitals is still near me', () => {
    for (const text of ['hikes near me', 'Hikes Near Me', 'HIKES NEAR ME', 'NEAR ME', 'HIKES AROUND ME', 'WATERFALLS NEAR ME', 'hikes NEAR ME', 'waterfalls NEAR ME']) {
      const s = parseSearch(text);
      assert.deepEqual([s.state, s.request?.nearMe], [null, true], text);
    }
  });
  it('a place in capitals is still that place', () => {
    const s = parseSearch('EASY HIKES IN DENVER');
    assert.deepEqual([s.state, s.request?.place, s.request?.filters], [null, 'denver', { effort: 'easier' }]);
  });
  it('LA is Los Angeles', () => {
    for (const text of ['LA', 'hikes near LA', 'hikes in LA', 'HIKES IN LA', 'LA hikes', 'best hikes LA']) {
      const s = parseSearch(text);
      assert.deepEqual([s.state, s.full, s.typed, s.name], [null, 'los angeles', 'los angeles', text], text);
    }
    for (const text of ['waterfalls near LA', 'LA waterfalls', 'waterfalls within 20 miles of LA']) {
      assert.equal(parseSearch(text).request?.place, 'los angeles', text);
    }
    assert.equal(parseSearch('LA, CA').typed, 'los angeles');
    assert.equal(parseSearch('LA, CA').state, 'CA');
    // A park there is in California.
    assert.deepEqual([parseSearch('Griffith Park LA').typed, parseSearch('Griffith Park LA').state], ['griffith park', 'CA']);
    for (const text of ['LA Jolla', 'LAS CRUCES', 'LA CANADA']) assert.equal(parseSearch(text).full, text.toLowerCase());
  });
  it('LA after a comma or a Louisiana town is Louisiana', () => {
    for (const [text, town] of [['Baton Rouge, LA', 'baton rouge'], ['baton rouge, la', 'baton rouge'], ['Baton Rouge LA', 'baton rouge'],
      ['BATON ROUGE LA', 'baton rouge'], ['baton rouge la', 'baton rouge'], ['Lake Charles LA', 'lake charles'], ['Some Village, LA', 'some village']] as const) {
      const s = parseSearch(text);
      assert.deepEqual([s.state, s.typed], ['LA', town], text);
    }
    const s = parseSearch('hikes near New Orleans LA');
    assert.deepEqual([s.state, s.typed], ['LA', 'new orleans']);
  });
  it('English words that are also codes need a comma', () => {
    assert.equal(parseSearch('hikes near me').state, null);
    for (const text of ['denver or', 'denver in', 'denver me', 'denver hi', 'denver ok', 'denver oh']) {
      assert.equal(parseSearch(text).state, null, text);
    }
    assert.equal(parseSearch('portland, me').state, 'ME');
    assert.equal(parseSearch('portland, or').state, 'OR');
  });
  it('a state with request words is not the whole search', () => {
    const s = parseSearch('waterfalls in Colorado');
    assert.equal(s.state, 'CO');
    assert.equal(s.wholeState, false);
    assert.deepEqual(s.request, { place: null, nearMe: false, radiusM: null, explicit: true, filters: { feature: 'waterfall' } });
  });
  it('a place name with a state keeps both', () => {
    const s = parseSearch('Twin Falls, Idaho');
    assert.equal(s.typed, 'twin falls');
    assert.equal(s.state, 'ID');
    assert.equal(s.request, null);
  });
});

describe('request words', () => {
  it('waterfalls near me', () => {
    const s = parseSearch('waterfalls near me');
    assert.deepEqual(s.request, { place: null, nearMe: true, radiusM: null, explicit: true, filters: { feature: 'waterfall' } });
    assert.equal(s.state, null);
  });
  it('near me wins over a place', () => {
    const s = parseSearch('waterfalls near Denver near me');
    assert.deepEqual(s.request, { place: null, nearMe: true, radiusM: null, explicit: true, filters: { feature: 'waterfall' } });
  });
  it('words before the connector are the request, words after are the place', () => {
    assert.deepEqual(parseSearch('easy hikes near Atlanta').request, {
      place: 'atlanta', nearMe: false, radiusM: null, explicit: true, filters: { effort: 'easier' },
    });
    assert.deepEqual(parseSearch('loop trails near Seattle').request, {
      place: 'seattle', nearMe: false, radiusM: null, explicit: true, filters: { shape: 'loop' },
    });
  });
  it('typed keeps the request words so the caller can try the whole text first', () => {
    assert.equal(parseSearch('easy hikes near Atlanta').typed, 'easy hikes near atlanta');
  });
  it('distance in miles, mi and km', () => {
    assert.deepEqual(parseSearch('waterfalls within 20 miles of Boulder').request, {
      place: 'boulder', nearMe: false, radiusM: 32187, explicit: true, filters: { feature: 'waterfall' },
    });
    assert.equal(parseSearch('hikes within 20 mi of Boulder').request?.radiusM, 32187);
    assert.equal(parseSearch('hikes within 20 km of Boulder').request?.radiusM, 20000);
  });
  it('the radius stops at 60 miles', () => {
    const s = parseSearch('within 500 miles of Boulder');
    assert.equal(s.request?.radiusM, 96561);
    assert.equal(s.request?.place, 'boulder');
  });
  it('a distance with no place uses the hiker location', () => {
    const r = parseSearch('hikes within 5 miles').request;
    assert.equal(r?.nearMe, true);
    assert.equal(r?.radiusM, 8047);
  });
  it('request words alone use the hiker location', () => {
    assert.deepEqual(parseSearch('easy waterfalls').request, {
      place: null, nearMe: true, radiusM: null, explicit: false, filters: { feature: 'waterfall', effort: 'easier' },
    });
  });
  it('request words with no connecting word still leave the rest as the place', () => {
    const easy = parseSearch('easy Atlanta hikes');
    assert.equal(easy.typed, 'easy atlanta');
    assert.deepEqual(easy.request, { place: 'atlanta', nearMe: false, radiusM: null, explicit: false, filters: { effort: 'easier' } });
    const falls = parseSearch('waterfalls Denver');
    assert.equal(falls.typed, 'waterfalls denver');
    assert.deepEqual(falls.request, { place: 'denver', nearMe: false, radiusM: null, explicit: false, filters: { feature: 'waterfall' } });
  });
  it('word lists: effort, shape, features', () => {
    assert.equal(parseSearch('beginner trails near me').request?.filters.effort, 'easier');
    assert.equal(parseSearch('challenging trails near me').request?.filters.effort, 'harder');
    assert.equal(parseSearch('steep hikes near me').request?.filters.effort, 'harder');
    assert.equal(parseSearch('out and back hikes near Denver').request?.filters.shape, 'out-and-back');
    assert.equal(parseSearch('lakes near me').request?.filters.feature, 'lake');
    assert.equal(parseSearch('summits in Utah').request?.filters.feature, 'summit');
    assert.equal(parseSearch('peaks near me').request?.filters.feature, 'summit');
    assert.equal(parseSearch('mountain top near me').request?.filters.feature, 'summit');
  });
});

describe('explicit: the area was stated', () => {
  it('true with a connecting word, a here-phrase or a distance', () => {
    for (const text of ['waterfalls near Denver', 'easy hikes in Atlanta', 'lakes around Boulder', 'summits within Utah',
      'waterfalls near me', 'nearby', 'lakes close by', 'easy hikes around me', 'hikes within 5 miles', 'easy within 10 mi of Boulder']) {
      assert.equal(parseSearch(text).request?.explicit, true, text);
    }
  });
  it('false when the words could be a name', () => {
    for (const text of ['Lake Trail', 'Loop Trail', 'Summit', 'waterfalls', 'Twin Lakes', 'waterfalls Denver', 'waterfalls Colorado']) {
      assert.equal(parseSearch(text).request?.explicit, false, text);
    }
  });
});

describe('stated: the place as typed after the connecting word', () => {
  it('keeps request words in the place, and their filters out', () => {
    for (const [text, stated] of [
      ['hikes near Mammoth Lakes', { place: 'mammoth lakes', full: 'mammoth lakes', filters: {} }],
      ['easy hikes near Twin Falls', { place: 'twin falls', full: 'twin falls', filters: { effort: 'easier' } }],
      ['waterfalls within 5 miles of Short Hills', { place: 'short hills', full: 'short hills', filters: { feature: 'waterfall' } }],
      ['loop trails near Twin Lakes within 5 miles', { place: 'twin lakes', full: 'twin lakes', filters: { shape: 'loop' } }],
      ['hikes near Denver waterfalls', { place: 'denver waterfalls', full: 'denver waterfalls', filters: {} }],
    ] as const) {
      assert.deepEqual(parseSearch(text).stated, stated, text);
    }
  });
  it('gives the place with and without its state', () => {
    assert.deepEqual(parseSearch('easy hikes near Mount Washington').stated, { place: 'mount', full: 'mount washington', filters: { effort: 'easier' } });
    assert.deepEqual(parseSearch('easy hikes near Summit, NJ').stated, { place: 'summit', full: 'summit nj', filters: { effort: 'easier' } });
  });
  it('is absent when no place is named there', () => {
    for (const text of ['hikes near lakes', 'waterfalls in Colorado', 'waterfalls near me', 'Twin Lakes', 'Denver', 'easy hikes near', 'waterfalls near Denver near me']) {
      assert.equal(parseSearch(text).stated, undefined, text);
    }
  });
  it('leaves the plain reading as it was', () => {
    assert.deepEqual(parseSearch('hikes near Denver waterfalls').request, {
      place: 'denver', nearMe: false, radiusM: null, explicit: true, filters: { feature: 'waterfall' },
    });
  });
});

describe('singular feature words', () => {
  it('count as request words before a connector or near me', () => {
    assert.deepEqual(parseSearch('falls near Denver').request, {
      place: 'denver', nearMe: false, radiusM: null, explicit: true, filters: { feature: 'waterfall' },
    });
    assert.equal(parseSearch('lake near me').request?.filters.feature, 'lake');
    assert.equal(parseSearch('peak in Colorado').request?.filters.feature, 'summit');
  });
  it('count when the whole text is request words', () => {
    assert.equal(parseSearch('summit').request?.filters.feature, 'summit');
    assert.equal(parseSearch('easy lake').request?.filters.feature, 'lake');
    for (const [text, place, feature] of [
      ['waterfall hikes near Atlanta', 'atlanta', 'waterfall'], ['kid friendly waterfall hikes near Atlanta', 'atlanta', 'waterfall'],
      ['easy lake trails in Seattle', 'seattle', 'lake'], ['summit hikes around Boulder', 'boulder', 'summit'],
      ['waterfall hikes Denver', 'denver', 'waterfall'], ['Denver waterfall hikes', 'denver', 'waterfall'], ['lake trails Seattle', 'seattle', 'lake'],
    ] as const) {
      const { request } = parseSearch(text);
      assert.deepEqual([text, request?.place, request?.filters.feature], [text, place, feature]);
    }
    for (const text of ['Standley Lake Trails', 'Longs Peak hikes', 'Crystal Lake Trail', 'Waterfall Trail Loop Road']) {
      assert.equal(parseSearch(text).request?.filters.feature, undefined, text);
    }
  });
  it('are plain words inside a name', () => {
    for (const text of ['Twin Falls', 'Devil Lake', 'Lone Peak', 'Mount Si summit']) {
      assert.equal(parseSearch(text).request, null, text);
    }
  });
});

describe('what we cannot filter on', () => {
  it('removes the phrase from typed and reports it', () => {
    const s = parseSearch('dog friendly hikes Denver');
    assert.deepEqual(s.unsupported, ['dogs']);
    assert.equal(s.typed, 'denver');
    assert.equal(s.request, null);
  });
  it('lists each once, in the order typed', () => {
    const s = parseSearch('kid-friendly shaded dogs parking kids Denver');
    assert.deepEqual(s.unsupported, ['kids', 'shade', 'dogs', 'parking']);
    assert.equal(s.typed, 'denver');
  });
  it('still reads request words beside them', () => {
    const s = parseSearch('stroller friendly waterfalls near me');
    assert.deepEqual(s.unsupported, ['kids']);
    assert.equal(s.request?.nearMe, true);
  });
});

describe('bare: the name without its state', () => {
  it('keeps the words we cannot filter on', () => {
    for (const [text, bare] of [['Dog Mountain, WA', 'dog mountain'], ['Dog Lake Utah', 'dog lake'], ['Dog Canyon', 'dog canyon'],
      ['Stone Mountain, GA', 'stone mountain'], ['Shady Lane hikes', 'shady lane'], ['dog friendly hikes Denver', 'dog friendly hikes denver'],
      ['Colorado', 'colorado'], ['Denver', 'denver']]) {
      assert.equal(parseSearch(text).bare, bare, text);
    }
  });
});

describe('messy text', () => {
  it('ignores case and extra spaces', () => {
    const s = parseSearch('   EASY    Hikes   NEAR    atlanta  ');
    assert.equal(s.name, 'EASY Hikes NEAR atlanta');
    assert.equal(s.request?.place, 'atlanta');
  });
  it('treats curly apostrophes like straight ones, and keeps the name as typed', () => {
    const s = parseSearch('Devil’s Lake');
    assert.equal(s.typed, "devil's lake");
    assert.equal(s.name, 'Devil’s Lake');
    assert.equal(s.request, null);
  });
  it('does not throw on blank, emoji or very long text', () => {
    const blank = parseSearch('   ');
    assert.deepEqual(blank, { name: '', typed: '', bare: '', full: '', state: null, wholeState: false, request: null, unsupported: [] });
    assert.equal(parseSearch('🏔').typed, '🏔');
    for (const text of ['x'.repeat(500), '🏔'.repeat(500), 'easy hikes near me '.repeat(40)]) {
      assert.ok(parseSearch(text).name.length <= 60);
    }
    assert.equal(parseSearch(`${'x'.repeat(58)}👍🏽 trail`).name, 'x'.repeat(58));
  });
});

describe('length, climb and time (055)', () => {
  const f = (text: string) => parseSearch(text).request?.filters;
  const mi = (n: number) => Math.round(n * 1609.344);

  it('reads at most, at least, between and about', () => {
    assert.deepEqual(f('easy hikes under 5 miles near Denver'), { effort: 'easier', lengthM: { max: mi(5) } });
    assert.deepEqual(f('hikes over 10 miles near Boulder')?.lengthM, { min: mi(10) });
    assert.deepEqual(f('trails less than 2 miles')?.lengthM, { max: mi(2) });
    assert.deepEqual(f('hikes 3-5 miles near Denver')?.lengthM, { min: mi(3), max: mi(5) });
    assert.deepEqual(f('hikes between 4 and 6 mi near Seattle')?.lengthM, { min: mi(4), max: mi(6) });
    assert.deepEqual(f('5+ mile hikes near Seattle')?.lengthM, { min: mi(5) });
    assert.deepEqual(f('hikes under 8 km')?.lengthM, { max: 8000 });
  });

  it('reads "a 5 mile hike" as about 5 miles', () => {
    assert.deepEqual(f('5 mile hikes near Seattle')?.lengthM, { min: mi(4), max: mi(6) });
    assert.deepEqual(f('5-mile loop near Portland'), { shape: 'loop', lengthM: { min: mi(4), max: mi(6) } });
  });

  it('keeps "within" and "miles from" as the radius', () => {
    const within = parseSearch('waterfalls within 20 miles of Boulder').request;
    assert.equal(within?.radiusM, mi(20));
    assert.equal(within?.filters.lengthM, undefined);
    assert.equal(f('hikes 10 miles from Denver')?.lengthM, undefined);
  });

  it('reads climb in feet, with or without "gain"', () => {
    assert.deepEqual(f('hikes with 2000 ft elevation gain')?.gainM, { min: 457, max: 762 });
    assert.deepEqual(f('hikes over 2,000 ft of climb near Denver')?.gainM, { min: 610 });
    assert.deepEqual(f('hikes over 2k ft near Denver')?.gainM, { min: 610 });
    assert.deepEqual(f('under 500 feet of gain near Atlanta')?.gainM, { max: 152 });
    assert.deepEqual(f('flat trails near Atlanta')?.gainM, { max: 100 });
  });

  it('reads time', () => {
    assert.deepEqual(f('2 hour hike near Denver')?.minutes, { min: 90, max: 150 });
    assert.deepEqual(f('hikes under 3 hours near Seattle')?.minutes, { max: 180 });
    assert.deepEqual(f('hikes under two hours')?.minutes, { max: 120 });
    assert.deepEqual(f('half day hike near Boulder')?.minutes, { min: 180, max: 330 });
    assert.deepEqual(f('quick hike near me')?.minutes, { max: 90 });
  });

  it('reads difficulty and order words', () => {
    assert.equal(f('moderate hikes near Seattle')?.effort, 'moderate');
    assert.equal(f('strenuous hikes near Denver')?.effort, 'harder');
    assert.equal(f('longest hikes near Denver')?.sort, 'longest');
    assert.equal(f('closest waterfalls')?.sort, 'closest');
  });

  it('leaves numbers out of the place and the name text', () => {
    const p = parseSearch('easy loop under 3 miles near Boulder');
    assert.equal(p.request?.place, 'boulder');
    assert.equal(p.typed, 'easy loop near boulder');
    assert.equal(parseSearch('short and easy hikes near Boulder').request?.place, 'boulder');
  });

  it('never reads a place or trail name as a size', () => {
    for (const name of ['Long Lake', 'Long Beach', 'Short Hills', 'Flat Rock', 'Great Falls', 'Ten Mile Trail', 'Lakeside']) {
      const p = parseSearch(name);
      assert.equal(p.request, null, name);
      assert.deepEqual(p.unsupported, [], name);
    }
    assert.equal(parseSearch('long hikes near Boulder').request?.filters.lengthM?.min, mi(8));
  });
});

describe('scenery Apex has no data on yet', () => {
  it('notes it and keeps the place', () => {
    for (const [text, kind, place] of [
      ['scenic hikes near Denver', 'views', 'denver'],
      ['hikes with views near Seattle', 'views', 'seattle'],
      ['canyon hikes in Utah', 'terrain', 'utah'],
      ['beach hikes near San Francisco', 'water', 'san francisco'],
      ['wildflower hikes', 'season', ''],
    ] as const) {
      const p = parseSearch(text);
      assert.deepEqual(p.unsupported, [kind], text);
      assert.equal(p.typed, place, text);
    }
  });
  it('a singular word in a name stays a name', () => {
    for (const name of ['Bear Canyon Trail', 'Snow Lake', 'Sunrise', 'Indiana Dunes', 'Glacier National Park', 'Mammoth Cave', 'Hot Springs, AR']) {
      assert.deepEqual(parseSearch(name).unsupported, [], name);
    }
    assert.equal(parseSearch('Indiana Dunes').typed, 'indiana dunes');
  });
});
