/** "8.5", "8,5" or "1,200" as a number. Null when empty, NaN when it isn't one. */
export function amount(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const plain = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) ? t.replaceAll(",", "") : t.replace(",", ".");
  return /^\d+(\.\d+)?$/.test(plain) ? Number(plain) : Number.NaN;
}

/** "Bo, Cam and 3 others", from the names shared and how many came in all. */
export function whoCame(names: string[], came: number, most = 4): string {
  // Someone who blocked you is in the number but not in the names.
  const shown = names.slice(0, names.length <= most ? names.length : most - 1);
  const rest = Math.max(0, came - shown.length);
  if (!shown.length) return "";
  if (rest) return `${shown.join(", ")} and ${rest} ${rest === 1 ? "other" : "others"}`;
  return shown.length === 1 ? shown[0]! : `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}
