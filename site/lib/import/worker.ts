/// <reference lib="webworker" />
import { hikesIn, open, type FileProblem, type FoundHike } from "./hikes.ts";

export interface ReadNews {
  hikes: FoundHike[];
  problems: FileProblem[];
  done: number;
  total: number;
  finished: boolean;
}

/** Most files at once, so a dropped folder can't run for ever. */
const MAX_FILES = 2_000;

/** Reads the files away from the page, so it never freezes, and stops when the page ends it. Nothing here uses the network. */
self.onmessage = async ({ data: given }: MessageEvent<File[]>) => {
  const data = given.slice(0, MAX_FILES);
  let hikes: FoundHike[] = [];
  let problems: FileProblem[] = [];
  let done = 0;
  let total = data.length;
  let last = 0;
  const tell = (finished: boolean) => {
    self.postMessage({ hikes, problems, done, total, finished } satisfies ReadNews);
    hikes = [];
    problems = [];
    last = performance.now();
  };
  for (const file of data) {
    let inside: ReturnType<typeof open>;
    try {
      inside = open(file.name, new Uint8Array(await file.arrayBuffer()));
    } catch {
      inside = { files: [], problems: [{ file: file.name, why: "broken" }] };
    }
    problems.push(...inside.problems);
    total += Math.max(0, inside.files.length - 1);
    for (const entry of inside.files) {
      try {
        const found = await hikesIn(entry.file, entry.read());
        hikes.push(...found.hikes);
        problems.push(...found.problems);
      } catch {
        problems.push({ file: entry.file, why: "broken" });
      }
      done++;
      if (performance.now() - last > 120) tell(false);
    }
    if (inside.files.length === 0) done++;
  }
  tell(true);
};
