import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { puzzleNumber, weekdayName } from './date.ts';
import {
  buildRidge,
  canExtend,
  isSolved,
  solveRidge,
  specFor,
  stepPath,
  type Cell,
  type RidgePuzzle,
} from './puzzle.ts';

function replay(puzzle: RidgePuzzle, path: readonly Cell[]): boolean {
  let walked: Cell[] = [];
  for (const cell of path) {
    const step = stepPath(walked, cell, puzzle);
    if (step.effect !== 'extend') return false;
    walked = step.path;
  }
  return isSolved(walked, puzzle);
}

describe('buildRidge', () => {
  it('is the same board every time for a date', () => {
    const a = buildRidge('2026-12-01');
    const b = buildRidge('2026-12-01');
    assert.deepEqual(a, b);
    assert.equal(a.number, puzzleNumber('2026-12-01'));
    assert.equal(a.number, 335);
    assert.equal(weekdayName('2026-12-01'), 'Tuesday');
  });

  it('changes with the date', () => {
    const a = buildRidge('2026-12-01');
    const b = buildRidge('2026-12-02');
    assert.notDeepEqual(
      { blocked: a.blocked, cairns: a.cairns },
      { blocked: b.blocked, cairns: b.cairns },
    );
  });

  it('meets the weekday spec and is solvable, for three of each day', () => {
    // 2026-11-30 is a Monday. Twenty-one days covers three of every spec.
    for (let offset = 0; offset < 21; offset++) {
      const date = new Date(2026, 10, 30 + offset);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const spec = specFor(key);
      const puzzle = buildRidge(key);
      assert.equal(puzzle.rows, spec.rows, key);
      assert.equal(puzzle.cols, spec.cols, key);
      assert.equal(puzzle.name, spec.name, key);
      assert.equal(puzzle.blocked.length, spec.blocked, key);
      assert.equal(puzzle.cairns.length, spec.cairns, key);
      assert.equal(puzzle.open, spec.rows * spec.cols - spec.blocked, key);
      assert.equal(puzzle.solution.length, puzzle.open, key);
      assert.ok(replay(puzzle, puzzle.solution), `solution rejected ${key}`);

      const found = solveRidge(puzzle);
      assert.ok(found, `solver missed ${key}`);
      assert.ok(isSolved(found!, puzzle), `solver path illegal ${key}`);

      const open = new Set(puzzle.solution.map((cell) => `${cell.r},${cell.c}`));
      for (const cell of puzzle.blocked) assert.equal(open.has(`${cell.r},${cell.c}`), false, key);
      for (const cairn of puzzle.cairns) assert.equal(open.has(`${cairn.r},${cairn.c}`), true, key);
      for (let i = 1; i < puzzle.cairns.length; i++) {
        const prev = puzzle.solution.findIndex((cell) => cell.r === puzzle.cairns[i - 1]!.r && cell.c === puzzle.cairns[i - 1]!.c);
        const next = puzzle.solution.findIndex((cell) => cell.r === puzzle.cairns[i]!.r && cell.c === puzzle.cairns[i]!.c);
        assert.ok(next >= prev + 2, `cairns adjacent on ${key}`);
      }
    }
  });
});

describe('stepPath', () => {
  const puzzle: RidgePuzzle = {
    date: '2026-12-01',
    number: 335,
    rows: 3,
    cols: 3,
    name: 'Test',
    blocked: [{ r: 2, c: 2 }],
    cairns: [
      { r: 0, c: 0 },
      { r: 0, c: 2 },
      { r: 2, c: 0 },
    ],
    open: 8,
    parSeconds: 30,
    solution: [],
  };

  it('only starts on cairn 1', () => {
    assert.equal(stepPath([], { r: 0, c: 1 }, puzzle).effect, 'ignore');
    assert.equal(stepPath([], { r: 1, c: 1 }, puzzle).effect, 'ignore');
    const start = stepPath([], { r: 0, c: 0 }, puzzle);
    assert.equal(start.effect, 'extend');
    assert.deepEqual(start.path, [{ r: 0, c: 0 }]);
  });

  it('rejects an adjacent cairn taken out of order and ignores a cliff', () => {
    const path = [
      { r: 0, c: 0 },
      { r: 1, c: 0 },
    ];
    // (2,0) is cairn 3, and cairn 2 at (0,2) is still ahead.
    assert.equal(stepPath(path, { r: 2, c: 0 }, puzzle).effect, 'reject');
    assert.equal(stepPath(path, { r: 2, c: 2 }, puzzle).effect, 'ignore');
    assert.equal(canExtend([{ r: 0, c: 0 }], { r: 0, c: 1 }, puzzle), true);
  });

  it('undoes by stepping back, and commits a legal step', () => {
    const one = stepPath([], { r: 0, c: 0 }, puzzle).path;
    const two = stepPath(one, { r: 0, c: 1 }, puzzle);
    assert.equal(two.effect, 'extend');
    const back = stepPath(two.path, { r: 0, c: 0 }, puzzle);
    assert.equal(back.effect, 'undo');
    assert.deepEqual(back.path, one);
  });

  it('does not count a partial path as solved', () => {
    const path = [
      { r: 0, c: 0 },
      { r: 0, c: 1 },
      { r: 0, c: 2 },
    ];
    assert.equal(isSolved(path, puzzle), false);
    assert.equal(stepPath(path, { r: 1, c: 2 }, puzzle).effect, 'extend');
  });
});
