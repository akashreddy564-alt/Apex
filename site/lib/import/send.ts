import type { FoundHike } from "./hikes.ts";

export interface Match {
  key: string;
  trail_id: string;
  name: string;
  region: string;
  along: number;
  covered: number;
  trail_km: number;
}
export type Saved = "added" | "duplicate" | "overlap" | "invalid";
type Call = <T>(name: string, args: Record<string, unknown>) => Promise<T>;

export const MATCH_BATCH = 25;
export const SAVE_BATCH = 50;

/** Sure enough to fill in for the hiker: most of the hike is on the trail, and most of the trail was hiked. */
export const isSure = (m: Match) => m.along >= 0.75 && m.covered >= 0.5;

/** Tries again when the connection drops or the server is busy, not when the answer is no. */
export async function steady<T>(run: () => Promise<T>, wait = (ms: number) => new Promise((r) => setTimeout(r, ms))): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      return await run();
    } catch (e) {
      if (n >= 3 || ["P0001", "P0429"].includes((e as { code?: string }).code ?? "")) throw e;
      await wait(700 * 2 ** n);
    }
  }
}

const batches = <T>(all: T[], size: number) => Array.from({ length: Math.ceil(all.length / size) }, (_, i) => all.slice(i * size, (i + 1) * size));

/** Looks up the trails. A batch that fails leaves its hikes without one; they can still be imported. */
export async function matchAll(call: Call, hikes: FoundHike[], onSome: (found: Match[], done: number) => void, stopped: () => boolean): Promise<number> {
  let done = 0;
  let missed = 0;
  for (const batch of batches(hikes, MATCH_BATCH)) {
    if (stopped()) return missed;
    let found: Match[] = [];
    try {
      found = await steady(() => call<Match[]>("match_hikes", { p_hikes: batch.map((h) => ({ key: h.key, line: h.line })) }));
    } catch {
      missed += batch.length;
    }
    done += batch.length;
    if (!stopped()) onSome(found, done);
  }
  return missed;
}

export interface ToSave {
  hike: FoundHike;
  trail: string | null;
}

/**
 * Saves hikes in order. Every answer is reported as it arrives, so when this
 * throws, what's left is whatever has no answer yet. Sending a hike twice is safe.
 */
export async function saveAll(call: Call, batch: string, platform: string, hikes: ToSave[], onSome: (answers: { key: string; status: Saved }[]) => void, stopped: () => boolean) {
  for (const part of batches(hikes, SAVE_BATCH)) {
    if (stopped()) return;
    const answers = await steady(() =>
      call<{ key: string; status: Saved }[]>("import_hikes", {
        p_batch: batch,
        p_platform: platform,
        p_hikes: part.map(({ hike: h, trail }) => ({ key: h.key, name: h.name, started_at: h.startedAt, ended_at: h.endedAt, km: h.km, gain_m: h.gainM, moving_s: h.movingS, trail_id: trail, line: h.line })),
      }),
    );
    onSome(answers);
  }
}
