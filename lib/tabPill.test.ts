import assert from 'node:assert/strict';
import { test } from 'node:test';

import { landingSlot, PILL_INSET, pillEdges, rubberBand, slotAt, slotCenter, slotWidth } from './tabPill.ts';

const row = { width: 390, pad: 0, count: 4 };

test('slots split the row evenly, inside the padding', () => {
  assert.equal(slotWidth(row), 97.5);
  assert.equal(slotWidth({ width: 420, pad: 10, count: 4 }), 100);
  assert.equal(slotWidth({ width: 390, pad: 0, count: 0 }), 0);
});

test('the pill sits inside its slot by the inset', () => {
  const { left, right } = pillEdges(row, 1);
  assert.equal(left, 97.5 + PILL_INSET);
  assert.equal(right, 195 - PILL_INSET);
  assert.equal(pillEdges({ width: 420, pad: 10, count: 4 }, 0).left, 10 + PILL_INSET);
});

test('slotAt clamps to the first and last tab', () => {
  assert.equal(slotAt(row, -40), 0);
  assert.equal(slotAt(row, 100), 1);
  assert.equal(slotAt(row, 600), 3);
  assert.equal(slotCenter(row, 2), 243.75);
});

test('a flick carries the landing past where the finger stopped', () => {
  // Stopped inside tab 1, near its right edge, flicking right.
  assert.equal(landingSlot(row, 180, 0), 1);
  assert.equal(landingSlot(row, 180, 400), 2);
  // A slow drift doesn't jump.
  assert.equal(landingSlot(row, 150, 50), 1);
  assert.equal(landingSlot(row, 120, -600), 0);
});

test('rubber band is free inside and resists past the ends', () => {
  assert.equal(rubberBand(150, 50, 340, 30), 150);
  const past = rubberBand(400, 50, 340, 30);
  assert.ok(past > 340 && past < 370);
  assert.ok(rubberBand(2000, 50, 340, 30) < 370);
  const before = rubberBand(0, 50, 340, 30);
  assert.ok(before < 50 && before > 20);
});
