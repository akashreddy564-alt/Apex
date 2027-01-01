import type { FileProblem, FoundHike, Problem } from "./hikes";
import type { ReadNews } from "./worker";

export const ACCEPT = ".gpx,.tcx,.gz,.zip,.fit,application/gpx+xml,application/zip";

/** Reads files on this device. Returns a way to stop. */
export function readFiles(files: File[], on: { news: (done: number, total: number) => void; done: (hikes: FoundHike[], problems: FileProblem[], twice: number) => void; failed: () => void }): () => void {
  const found = new Map<string, FoundHike>();
  const bad: FileProblem[] = [];
  let twice = 0;
  const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  w.onmessage = ({ data }: MessageEvent<ReadNews>) => {
    for (const h of data.hikes) {
      if (found.has(h.key)) twice++;
      else found.set(h.key, h);
    }
    bad.push(...data.problems);
    on.news(data.done, data.total);
    if (!data.finished) return;
    w.terminate();
    on.done(
      [...found.values()].sort((a, b) => (b.day ?? "").localeCompare(a.day ?? "")),
      bad,
      twice,
    );
  };
  w.onerror = () => {
    w.terminate();
    on.failed();
  };
  w.postMessage(files);
  return () => w.terminate();
}

export const WHY: Record<Problem, string> = {
  "not-gps": "This isn’t a GPX or TCX file.",
  broken: "The file is cut off or damaged, or has parts Apex won’t open. Export it again.",
  "too-many-points": "It has more than 400,000 points. Export one hike at a time.",
  "too-many-tracks": "It has more than 5,000 hikes in it. Export fewer at a time.",
  "too-big": "It’s bigger than 60 MB.",
  "too-short": "It’s shorter than 200 meters.",
  fit: "FIT files from watches can’t be read yet. Export as GPX instead.",
};
