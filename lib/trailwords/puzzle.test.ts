import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildPuzzle, formatTime, lineCells, occurrences, SIZE, WORD_COUNT, WORDS, wordAt, wordsFor } from './puzzle.ts';

describe('buildPuzzle', () => {
  it('is the same puzzle for the same date', () => {
    assert.deepEqual(buildPuzzle('2026-12-05'), buildPuzzle('2026-12-05'));
  });
  it('differs day to day', () => {
    assert.notDeepEqual(buildPuzzle('2026-12-05').grid, buildPuzzle('2026-12-06').grid);
  });
  it('places every word, spelled out on its cells, for a year of days', () => {
    const day = new Date(2026, 0, 1);
    for (let i = 0; i < 365; i++) {
      const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
      const p = buildPuzzle(key);
      assert.equal(p.grid.length, SIZE);
      assert.ok(p.grid.every((row) => row.length === SIZE && row.every((ch) => /^[A-Z]$/.test(ch))));
      assert.equal(p.words.length, WORD_COUNT, key);
      for (const w of p.words) {
        assert.equal(w.cells.map(([r, c]) => p.grid[r]![c]).join(''), w.word);
        // Exactly one copy, so the one you find is the one that counts.
        assert.equal(occurrences(p.grid, w.word), 1, `${key} ${w.word}`);
      }
      day.setDate(day.getDate() + 1);
    }
  });
});

describe('wordAt', () => {
  const p = buildPuzzle('2026-12-05');
  const w = p.words[0]!;
  const first = w.cells[0]!;
  const last = w.cells[w.cells.length - 1]!;
  it('finds a word dragged either way', () => {
    assert.equal(wordAt(p, first, last), w.word);
    assert.equal(wordAt(p, last, first), w.word);
  });
  it('ignores a drag that stops short', () => {
    assert.equal(wordAt(p, first, w.cells[1]!), null);
  });
});

describe('lineCells', () => {
  it('walks a diagonal', () => assert.deepEqual(lineCells([0, 0], [2, 2]), [[0, 0], [1, 1], [2, 2]]));
  it('refuses a knight move', () => assert.equal(lineCells([0, 0], [1, 2]), null));
});

it('formats time', () => assert.equal(formatTime(67), '1:07'));

describe('wordsFor', () => {
  it('never repeats a word until the whole list has been used', () => {
    const perCycle = Math.floor(WORDS.length / WORD_COUNT);
    assert.ok(perCycle >= 30, `only ${perCycle} days per cycle`);
    const seen = new Set<string>();
    const day = new Date(Date.UTC(2026, 0, 1));
    for (let i = 0; i < perCycle; i++) {
      for (const w of wordsFor(day.toISOString().slice(0, 10))) {
        assert.ok(!seen.has(w), `${w} repeated on day ${i}`);
        seen.add(w);
      }
      day.setUTCDate(day.getUTCDate() + 1);
    }
  });
  it('has no word inside another', () => {
    for (const a of WORDS) for (const b of WORDS) if (a !== b) assert.ok(!a.includes(b), `${b} in ${a}`);
  });
});
