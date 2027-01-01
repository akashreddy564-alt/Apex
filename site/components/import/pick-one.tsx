"use client";

import { FileUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button, Notice } from "@/components/account/ui";
import { buttonClass } from "@/lib/look";
import type { Carried } from "@/lib/carry";
import type { FileProblem, FoundHike } from "@/lib/import/hikes";
import { readFiles, WHY } from "@/lib/import/reader";
import { climb, length, shortDate, useUnits } from "@/lib/units";

import { FileInput } from "./file-input";
import { Outline } from "./outline";

/** For a leader filling in a club form: one file, one track or route from it, and only its summary goes on. */
export function PickOne({ onPick }: { onPick: (c: Carried) => void }) {
  const u = useUnits();
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<FoundHike[] | null>(null);
  const [problems, setProblems] = useState<FileProblem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [used, setUsed] = useState<string | null>(null);
  const stop = useRef<() => void>(() => undefined);
  useEffect(() => () => stop.current(), []);

  function use(h: FoundHike) {
    setUsed(h.name || h.file);
    setFound(null);
    onPick({ name: h.name, distance_m: Math.round(h.km * 1000), gain_m: h.gainM, shape: h.shape, day: h.day });
  }
  function read(files: File[]) {
    setBusy(true);
    setError(null);
    setUsed(null);
    setFound(null);
    stop.current = readFiles(files.slice(0, 1), {
      news: () => undefined,
      done: (hikes, bad) => {
        setBusy(false);
        setProblems(bad);
        setFound(hikes);
      },
      failed: () => {
        setBusy(false);
        setError("Your browser stopped reading the file. Try a smaller one.");
      },
    });
  }

  return (
    <div>
      <label className={buttonClass("plain", "cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-climb")}>
        <FileUp aria-hidden className="size-4" /> {busy ? "Reading…" : "Fill in from a GPX file"}
        <FileInput disabled={busy} onFiles={read} />
      </label>
      {busy && (
        <Button
          className="ml-2"
          look="plain"
          onClick={() => {
            stop.current();
            setBusy(false);
          }}
        >
          Cancel
        </Button>
      )}
      <p className="mt-2 max-w-[56ch] text-[14px] text-muted-ink leading-snug">Read on this device and not uploaded. Only the distance, climb, shape and name come across, and you can change them all.</p>
      <div aria-live="polite">
        {used && <p className="mt-3 font-medium text-[15px] text-streak">Filled in from “{used}”. Check the numbers below.</p>}
        {error && <p className="mt-3 text-[15px] text-d5">{error}</p>}
        {found && found.length === 0 && (
          <div className="mt-3">
            <Notice tone="bad">{problems[0] ? WHY[problems[0].why] : "There’s no track or route in this file."}</Notice>
          </div>
        )}
        {found && found.length > 0 && (
          <div className="mt-4">
            <p className="font-semibold text-[15px]">{found.length === 1 ? "Is this it?" : "Which one?"}</p>
            <ul className="mt-2 max-h-96 divide-y divide-line overflow-y-auto rounded-2xl bg-white ring-1 ring-line">
              {found.slice(0, 100).map((h) => (
                <li className="flex items-center gap-4 px-4 py-3" key={h.key}>
                  <Outline className="size-12 shrink-0" line={h.line} />
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-semibold text-[15.5px]">{h.name || "No name"}</p>
                    <p className="text-[14.5px] text-muted-ink">
                      {length(h.km * 1000, u)}, {h.gainM === null ? "no heights in the file" : `↑ ${climb(h.gainM, u)}`}
                      {h.planned ? ", a planned route" : h.day ? `, ${shortDate(h.day)}` : ", no date"}
                    </p>
                  </div>
                  <Button look="plain" onClick={() => use(h)}>
                    Use
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
