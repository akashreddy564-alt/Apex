import { sunsetAt } from '@/lib/sun';

const MIN = 60_000;

test('Yosemite Valley in December sets around 4:46 pm PST', () => {
  const at = sunsetAt(37.7456, -119.5936, new Date(2026, 11, 20, 12));
  expect(at).not.toBeNull();
  expect(Math.abs(at!.getTime() - Date.parse('2026-12-21T00:46:00Z'))).toBeLessThanOrEqual(10 * MIN);
});

test('Denver on the June solstice sets around 8:31 pm MDT', () => {
  const at = sunsetAt(39.7392, -104.9903, new Date(2026, 5, 21, 12));
  expect(Math.abs(at!.getTime() - Date.parse('2026-06-22T02:31:00Z'))).toBeLessThanOrEqual(10 * MIN);
});

test('no sunset in the polar night', () => {
  expect(sunsetAt(78, 15, new Date(2026, 11, 20, 12))).toBeNull();
});
