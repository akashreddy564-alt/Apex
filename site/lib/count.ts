import { comingBack, countOnce, viaOf, type Step } from "./countRules";

const TODAY = "apex-counted";
const JOINED = "apex-joined";
const today = () => new Date().toISOString().slice(0, 10);

/** Only the real site counts, or one talking to a server on this computer. Previews of the site don't. */
function counts(server: string): boolean {
  const here = window.location.hostname;
  return here === "hikeapex.com" || here === "www.hikeapex.com" || new URL(server).hostname === "localhost";
}

/**
 * Adds one to today's total for a step. It sends the step and the kind of page,
 * never who, which club or the address, and leaves out the sign-in on purpose.
 * Nothing waits for it, and nothing breaks when it fails.
 */
export function countStep(step: Step): void {
  try {
    const server = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!server || !key || !counts(server)) return;
    const via = viaOf(window.location.pathname);
    const keep = countOnce(localStorage.getItem(TODAY), today(), step, via);
    if (!keep) return;
    localStorage.setItem(TODAY, keep);
    if (step === "joined" && !localStorage.getItem(JOINED)) localStorage.setItem(JOINED, JSON.stringify({ day: today() }));
    void fetch(`${server.replace(/\/$/, "")}/rest/v1/rpc/count_web_step`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_step: step, p_via: via }),
      credentials: "omit",
      referrerPolicy: "no-referrer",
      // Still arrives when the page is on its way out, as with Google sign-in.
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Storage is off. Not counted.
  }
}

/** A member is looking at a club: were they away a week, or a month? */
export function countReturn(): void {
  try {
    const back = comingBack(localStorage.getItem(JOINED), today());
    if (!back) return;
    localStorage.setItem(JOINED, back.keep);
    back.due.forEach(countStep);
  } catch {
    // Storage is off. Not counted.
  }
}
