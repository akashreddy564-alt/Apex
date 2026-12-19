const JOINER = 0x200d;

/** Code points that belong to the character before them: accents, emoji style, skin tone, keycap and flag tags. */
const isMark = (code: number): boolean =>
  (code >= 0x300 && code <= 0x36f) ||
  (code >= 0xfe00 && code <= 0xfe0f) ||
  code === 0x20e3 ||
  (code >= 0x1f3fb && code <= 0x1f3ff) ||
  (code >= 0xe0020 && code <= 0xe007f);
/** Two of these make a flag. */
const isFlagLetter = (code: number): boolean => code >= 0x1f1e6 && code <= 0x1f1ff;

/**
 * At most `max` UTF-16 units of the text, without cutting an emoji or an
 * accented letter in two, nor keeping a half the text already ends in (a text
 * field's own limit can leave one). By hand, because Hermes has no Intl.Segmenter.
 */
export function cutText(typed: string, max: number): string {
  const text = typed.replace(/[\ud800-\udbff]$/, '').replace(/\u200d$/, '');
  if (text.length <= max) return text;
  let end = 0; // where the last whole character that fits ends
  let at = 0;
  let before = 0;
  let flagLetters = 0;
  for (const char of text) {
    const code = char.codePointAt(0)!;
    const joins = code === JOINER || before === JOINER || isMark(code) || (isFlagLetter(code) && flagLetters % 2 === 1);
    if (!joins) end = at;
    if (at >= max && !joins) break;
    if (at + char.length > max) break;
    at += char.length;
    before = code;
    flagLetters = isFlagLetter(code) ? flagLetters + 1 : 0;
  }
  return text.slice(0, end);
}
