/**
 * The hikes on hikeapex.com/georgia, by the short names its links use. Same
 * trails as migration 061 and site/lib/georgia.ts.
 */
export const GEORGIA_IDS: Record<string, string> = {
  blood: '9be91fd0-a6bf-4081-b384-014699461e57',
  raven: '169e2460-6ca7-5d11-a2fa-ba0c1fb9d219',
  yonah: '4c955d6d-98d1-564d-a268-eccbb36df46f',
  tallulah: '3f6d2b1e-58c4-4a7f-9b0d-6e1c2a9f4d71',
  stone: 'a00fe9e9-4a7e-5c72-99b8-08fb2dce276d',
  kennesaw: '443d5835-3741-5ea7-bba6-1942c2383503',
  cloudland: '74f63342-24f6-5946-ab46-05571bb10e7e',
  panther: '39e701fa-0d73-5a9f-8276-19fa29c6d4c2',
  palisades: '784d4998-b98a-5330-8552-28924e588722',
  sweetwater: 'e21bc39f-8717-59cb-9c6f-ec2192c6ed18',
  providence: '8c2e7a45-1d3b-4f96-a5e8-0b7d9c3f6a12',
  vickery: '5a210b41-b0a7-5123-b7a8-ba1b93c68af9',
  rabun: 'a52daec3-4e1f-5568-b627-f77726fb8cbe',
  edge: 'c7e1d4a2-3b5f-4e8a-9d61-2f0b7a4c8e15',
  desoto: 'f674894c-8767-557f-8e6a-49a71c636413',
  cochran: 'f78b4103-4732-5f29-ae15-e98530179671',
};

export interface GeorgiaList {
  /** Trail ids, best first. */
  ranked: string[];
  /** Hiked, but not placed: below everything in `ranked`. */
  rest: string[];
  /** The list's token on the server, to count that it reached Apex. */
  token: string | null;
}

/** `l=blood.raven~stone` from the page's "Open in Apex" link. Null when there's no list in it. */
export function parseGeorgiaList(l: unknown, t: unknown): GeorgiaList | null {
  if (typeof l !== 'string') return null;
  const seen = new Set<string>();
  const ids = (part: string | undefined) =>
    (part ?? '').split('.').flatMap((slug) => {
      const id = Object.hasOwn(GEORGIA_IDS, slug) ? GEORGIA_IDS[slug] : undefined;
      if (!id || seen.has(id)) return [];
      seen.add(id);
      return [id];
    });
  const [top, others] = l.split('~');
  const ranked = ids(top);
  const rest = ids(others);
  if (ranked.length === 0) return null;
  return { ranked, rest, token: typeof t === 'string' && /^[0-9a-f]{32}$/.test(t) ? t : null };
}

/** The list in an `apex://georgia?l=…&t=…` link. Null for any other link. */
export function georgiaFromUrl(url: string | null | undefined): GeorgiaList | null {
  if (!url || !/^[a-z][a-z0-9+.-]*:\/\/(?:[^?#]*\/)?georgia\/?\?/i.test(url)) return null;
  const part = (name: string) => {
    const raw = new RegExp(`[?&]${name}=([^&#]*)`).exec(url)?.[1];
    if (raw == null) return null;
    try {
      return decodeURIComponent(raw);
    } catch {
      return null;
    }
  };
  return parseGeorgiaList(part('l'), part('t'));
}
