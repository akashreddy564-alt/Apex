import { isTap, shouldDismiss } from '@/lib/keyboardTap';

const field = {};
const other = {};
const rect = { x: 10, y: 100, width: 200, height: 40 };

it('closes the keyboard on a tap outside the field being typed in', () => {
  expect(shouldDismiss({ focusedAtStart: field, focusedNow: field, rect, point: { x: 50, y: 400 } })).toBe(true);
});

it('keeps it open for a tap inside that field (moving the cursor)', () => {
  expect(shouldDismiss({ focusedAtStart: field, focusedNow: field, rect, point: { x: 50, y: 120 } })).toBe(false);
});

it('keeps it open when the tap moved typing to another field', () => {
  expect(shouldDismiss({ focusedAtStart: field, focusedNow: other, rect, point: { x: 50, y: 400 } })).toBe(false);
});

it('does nothing when no field was focused', () => {
  expect(shouldDismiss({ focusedAtStart: null, focusedNow: null, rect: null, point: { x: 0, y: 0 } })).toBe(false);
});

it('treats a scroll or drag as not a tap', () => {
  expect(isTap({ x: 0, y: 0, t: 0 }, { x: 2, y: 3, t: 120 })).toBe(true);
  expect(isTap({ x: 0, y: 0, t: 0 }, { x: 0, y: 80, t: 200 })).toBe(false);
  expect(isTap({ x: 0, y: 0, t: 0 }, { x: 1, y: 1, t: 1200 })).toBe(false);
});
