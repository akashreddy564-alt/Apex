/**
 * Find friends from contacts (055): what the phone hashes. Pure, so tests
 * can check it matches what match_contacts hashes on the server:
 *
 *   email  trimmed, lower case            sha256("maya@example.com")
 *   phone  digits only, with country code sha256("14155550123")
 *
 * Supabase keeps auth.users.phone as E.164 digits without the "+", so a
 * number saved without a country code gets this phone's own region's code.
 */

/** Calling codes for the regions most Apex hikers are in; others match only numbers saved with "+". */
const CALLING_CODES: Record<string, string> = {
  US: '1', CA: '1', PR: '1', MX: '52', BR: '55', AR: '54', CL: '56', CO: '57', PE: '51',
  GB: '44', IE: '353', FR: '33', DE: '49', ES: '34', PT: '351', IT: '39', NL: '31', BE: '32',
  CH: '41', AT: '43', SE: '46', NO: '47', DK: '45', FI: '358', PL: '48', CZ: '420', IS: '354',
  IN: '91', PK: '92', BD: '880', LK: '94', NP: '977', CN: '86', HK: '852', TW: '886', JP: '81',
  KR: '82', SG: '65', MY: '60', PH: '63', ID: '62', TH: '66', VN: '84', AE: '971', SA: '966',
  IL: '972', TR: '90', ZA: '27', NG: '234', KE: '254', EG: '20', AU: '61', NZ: '64',
};

/** "en-US" → "1"; null when the region is unknown. */
export function callingCodeFor(locale: string | null | undefined): string | null {
  const region = locale?.match(/[-_]([A-Za-z]{2})(?:$|[-_@])/)?.[1]?.toUpperCase();
  return region ? (CALLING_CODES[region] ?? null) : null;
}

export function normalizeEmail(raw: string | null | undefined): string | null {
  const e = raw?.trim().toLowerCase() ?? '';
  // One @, something on both sides, a dot in the domain.
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

const plausible = (d: string) => d.length >= 8 && d.length <= 15;

/**
 * Every way this number could be stored as E.164 digits. "+44 20 7946 0958"
 * and "0044…" are already international. "(415) 555-0123" gets the region's
 * code, with a national trunk 0 dropped ("020 7946…" in the UK). A long
 * number with no "+" might already carry its code, so it's kept as is too.
 */
export function phoneVariants(raw: string | null | undefined, callingCode: string | null): string[] {
  const s = raw?.trim() ?? '';
  if (!s) return [];
  const digits = s.replace(/\D/g, '');
  if (s.startsWith('+')) return plausible(digits) ? [digits] : [];
  if (digits.startsWith('00')) return plausible(digits.slice(2)) ? [digits.slice(2)] : [];
  const out = new Set<string>();
  if (callingCode) {
    const national = digits.replace(/^0+/, '');
    if (national.length >= 6) out.add(callingCode + national);
  }
  if (digits.length >= 11 && !digits.startsWith('0')) out.add(digits);
  return [...out].filter(plausible);
}

export interface ContactEntry {
  emails?: readonly { address?: string | null }[] | null;
  phones?: readonly { number?: string | null }[] | null;
}

/** Every distinct string to hash for these contacts, emails first. */
export function contactKeys(contacts: readonly ContactEntry[], callingCode: string | null): string[] {
  const emails = new Set<string>();
  const phones = new Set<string>();
  for (const c of contacts) {
    for (const e of c.emails ?? []) {
      const n = normalizeEmail(e?.address);
      if (n) emails.add(n);
    }
    for (const p of c.phones ?? []) for (const v of phoneVariants(p?.number, callingCode)) phones.add(v);
  }
  return [...emails, ...phones];
}

/** The server's limits (055): 2000 hashes a call, 10000 a day. */
export const MAX_PER_CALL = 2000;
export const MAX_PER_DAY = 10000;

export function batches<T>(items: readonly T[], size = MAX_PER_CALL, max = MAX_PER_DAY): T[][] {
  const kept = items.slice(0, max);
  const out: T[][] = [];
  for (let i = 0; i < kept.length; i += size) out.push(kept.slice(i, i + size));
  return out;
}
