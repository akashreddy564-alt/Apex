/** Sends a reviewed import: the summary of each hike, never its line, file or times of day. */
export interface Row {
  fingerprint: string;
  provider: string;
  kind: "hike" | "plan";
  title: string;
  hiked_on: string | null;
  distance_m: number;
  gain_m: number | null;
  trail_id: string | null;
  keep_both?: boolean;
}
export interface Saved {
  fingerprint: string;
  status: "added" | "already" | "like" | "invalid";
  id: string | null;
  /** What it looks like: something already in their imports or their Apex log. */
  like: { kind: string; title: string; hiked_on: string | null; distance_m: number | null } | null;
}
type Got = { ok: true; data: Saved[] } | { ok: false; message: string };

export const SAVE_BATCH = 50;

/**
 * Saves in fifties and reports each answer as it arrives, so if the connection
 * goes, what's left is whatever has no answer. Sending a hike twice is safe.
 */
export async function saveAll(send: (rows: Row[]) => Promise<Got>, rows: Row[], onSome: (answers: Saved[]) => void, stopped: () => boolean): Promise<string | null> {
  for (let i = 0; i < rows.length; i += SAVE_BATCH) {
    if (stopped()) return null;
    const got = await send(rows.slice(i, i + SAVE_BATCH));
    if (!got.ok) return got.message;
    onSome(got.data);
  }
  return null;
}
