/**
 * The page's three calls to Apex's server (migration 061), straight from the
 * browser with the public key the app itself ships with. Every one may fail:
 * your list, its picture and its link work without them.
 */
const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export interface Standing {
  id: string;
  /** Share of its match-ups it won, 0 to 100. */
  score: number;
  votes: number;
  place: number;
}

export interface Results {
  ballots: number;
  /** Empty until enough lists are in. */
  standings: Standing[];
}

/** Lists needed before Georgia's ranking shows. Same number as migration 061. */
export const NEEDED = 10;

async function rpc(name: string, body: object): Promise<unknown> {
  if (!URL_BASE || !KEY) return null;
  try {
    const res = await fetch(`${URL_BASE}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export async function sendList(token: string, ranked: string[], rest: string[], source: string | null): Promise<boolean> {
  return (await rpc("submit_ballot", { p_board: "georgia", p_token: token, p_ranked: ranked, p_rest: rest, p_source: source })) === true;
}

export async function fetchResults(): Promise<Results | null> {
  const rows = await rpc("ballot_results", { p_board: "georgia" });
  if (!Array.isArray(rows)) return null;
  const standings = rows.flatMap((row: Record<string, unknown>) =>
    typeof row.trail_id === "string"
      ? [{ id: row.trail_id, score: Number(row.score) || 0, votes: Number(row.votes) || 0, place: Number(row.place) || 0 }]
      : [],
  );
  return { ballots: Number((rows[0] as Record<string, unknown> | undefined)?.ballots) || 0, standings };
}
