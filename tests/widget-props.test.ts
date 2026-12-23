import { plistSafe } from '@/lib/widgetProps';

test('drops null and undefined values so iOS can save the props', () => {
  const out = plistSafe({ a: 1, b: null, c: undefined, d: 'x', e: 0, f: false, g: '' });
  expect(out).toEqual({ a: 1, d: 'x', e: 0, f: false, g: '' });
  expect(Object.values(out).some((v) => v == null)).toBe(false);
});
