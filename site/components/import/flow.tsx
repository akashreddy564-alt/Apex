"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { History, type Summary } from "@/components/account/history";
import { Button, buttonClass, Check, Notice, Tabs } from "@/components/account/ui";
import { Confirm } from "@/components/club/invite";
import { myClubs, type MyClub, type Share } from "@/lib/clubs";
import { countStep } from "@/lib/count";
import type { Doubt, FileProblem, FoundHike, Problem } from "@/lib/import/hikes";
import { PLATFORMS, type PlatformId } from "@/lib/import/platforms";
import { isSure, matchAll, saveAll, type Match, type Saved } from "@/lib/import/send";
import type { ReadNews } from "@/lib/import/worker";
import { useAccount } from "@/lib/session";
import { plain, rpc, supabase } from "@/lib/supabase";
import { climb, count, distance, plural, shortDate, useUnits } from "@/lib/units";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/utils";

import { celebrate, HEAD } from "@/components/club/parts/bits";
import { Pines } from "@/components/club/parts/poster";
import { Climbing } from "./climbing";

type Step = "choose" | "reading" | "matching" | "review" | "saving" | "stopped" | "done";
type Edit = { on: boolean; trail: string | null };
const PAGE = 60;

export function ImportFlow() {
  const [step, setStep] = useState<Step>("choose");
  const [platform, setPlatform] = useState<PlatformId | null>(null);
  const [hikes, setHikes] = useState<FoundHike[]>([]);
  const [problems, setProblems] = useState<FileProblem[]>([]);
  const [repeats, setRepeats] = useState(0);
  const [progress, setProgress] = useState({ done: 0, total: 1 });
  const [matches, setMatches] = useState<Map<string, Match[]>>(new Map());
  const [unmatched, setUnmatched] = useState(0);
  const [edits, setEdits] = useState<Map<string, Edit>>(new Map());
  const [answers, setAnswers] = useState<Map<string, Saved>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [clubs, setClubs] = useState<Map<string, boolean>>(new Map());
  const batch = useRef("");
  const worker = useRef<Worker | null>(null);
  // Each start or stop gets a new number; work for an old number is ignored.
  const run = useRef(0);
  // The save on its way, if any: undoing or carrying on waits for its answer.
  const saving = useRef<Promise<void>>(Promise.resolve());
  const { profile } = useAccount();
  const past = useLoad(`imports:${profile?.id}`, () => rpc<PastImport[]>("my_imports"));
  const mine = useLoad(`import-clubs:${profile?.id}`, async () => {
    const [list, shares] = await Promise.all([myClubs(), supabase().from("club_shares").select("*")]);
    if (shares.error) throw shares.error;
    return list.flatMap((club) => {
      const share = (shares.data as (Share & { club_id: string })[]).find((s) => s.club_id === club.id && s.hikes);
      return share ? [{ club, share }] : [];
    });
  });

  useEffect(
    () => () => {
      run.current++;
      worker.current?.terminate();
    },
    [],
  );
  useEffect(() => {
    if (step !== "saving") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [step]);

  const reset = useCallback(() => {
    run.current++;
    worker.current?.terminate();
    setStep("choose");
    setHikes([]);
    setProblems([]);
    setRepeats(0);
    setMatches(new Map());
    setUnmatched(0);
    setEdits(new Map());
    setAnswers(new Map());
    setError(null);
  }, []);

  function read(files: File[]) {
    if (!files.length) return;
    reset();
    const me = run.current;
    batch.current = crypto.randomUUID();
    countStep("import_started");
    setStep("reading");
    setProgress({ done: 0, total: files.length });
    const found = new Map<string, FoundHike>();
    const bad: FileProblem[] = [];
    let twice = 0;
    const w = new Worker(new URL("../../lib/import/worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    w.onmessage = ({ data }: MessageEvent<ReadNews>) => {
      if (run.current !== me) return;
      for (const h of data.hikes) {
        if (found.has(h.key)) twice++;
        else found.set(h.key, h);
      }
      bad.push(...data.problems);
      setProgress({ done: data.done, total: data.total });
      if (!data.finished) return;
      w.terminate();
      const all = [...found.values()].sort((a, b) => (b.startedAt ?? "").localeCompare(a.startedAt ?? ""));
      setHikes(all);
      setProblems(bad);
      setRepeats(twice);
      setEdits(new Map(all.map((h) => [h.key, { on: h.doubt === null, trail: null }])));
      if (all.length) void match(all);
      else {
        countStep("import_failed");
        setStep("review");
      }
    };
    w.onerror = () => {
      if (run.current !== me) return;
      w.terminate();
      countStep("import_failed");
      setError("Your browser stopped reading the files. Try fewer at a time.");
      setStep("choose");
    };
    w.postMessage(files);
  }

  async function match(all: FoundHike[]) {
    const me = run.current;
    setStep("matching");
    setProgress({ done: 0, total: all.length });
    const missed = await matchAll(
      rpc,
      all,
      (found, done) => {
        setProgress({ done, total: all.length });
        setMatches((was) => {
          const next = new Map(was);
          for (const m of found) next.set(m.key, [...(next.get(m.key) ?? []).filter((x) => x.trail_id !== m.trail_id), m]);
          return next;
        });
        setEdits((was) => {
          const next = new Map(was);
          for (const m of found) {
            const e = next.get(m.key);
            if (e && !e.trail && isSure(m)) next.set(m.key, { ...e, trail: m.trail_id });
          }
          return next;
        });
      },
      () => run.current !== me,
    );
    if (run.current !== me) return;
    setUnmatched(missed);
    setStep("review");
  }

  /** Clubs whose choice about imports was changed on this page. */
  async function shareWith(on: boolean) {
    for (const { club, share } of mine.data ?? []) {
      const want = clubs.get(club.id);
      if (want !== on || want === countsAll(share)) continue;
      await rpc("set_club_imports", { p_club: club.id, p_on: on });
    }
  }

  async function save() {
    const me = ++run.current;
    setError(null);
    setStep("saving");
    await saving.current;
    if (run.current !== me) return;
    saving.current = send(me);
  }

  async function send(me: number) {
    const left = hikes.filter((h) => edits.get(h.key)?.on && !answers.has(h.key));
    const got = new Map(answers);
    setProgress({ done: got.size, total: got.size + left.length });
    try {
      // Off before saving, on after, so a club never counts a hike it shouldn't.
      await shareWith(false);
      await saveAll(
        rpc,
        batch.current,
        platform ?? "other",
        left.map((hike) => ({ hike, trail: edits.get(hike.key)?.trail ?? null })),
        (some) => {
          for (const a of some) got.set(a.key, a.status);
          setAnswers(new Map(got));
          if (run.current === me) setProgress({ done: got.size, total: answers.size + left.length });
        },
        () => run.current !== me,
      );
      if (run.current !== me) return;
      await shareWith(true);
      // Hikes that were here already are fine; none that could be saved isn't.
      countStep([...got.values()].some((s) => s !== "invalid") ? "import_done" : "import_failed");
      setStep("done");
    } catch (e) {
      if (run.current !== me) return;
      countStep("import_failed");
      setError(plain(e));
      setStep("stopped");
    }
    past.reload();
    mine.reload();
  }

  function stop() {
    run.current++;
    setStep("stopped");
    past.reload();
  }

  async function undo(id: string) {
    setError(null);
    await saving.current;
    try {
      await rpc("undo_import", { p_batch: id });
      if (id === batch.current) reset();
      past.reload();
    } catch (e) {
      setError(plain(e));
    }
  }

  if (step === "reading" || step === "matching" || step === "saving")
    return (
      <Working
        cancel={step === "saving" ? stop : reset}
        cancelLabel={step === "saving" ? "Stop here" : "Cancel"}
        done={progress.done}
        note={
          step === "reading"
            ? "This happens on your own device. The files aren’t uploaded."
            : step === "matching"
              ? "Comparing the shape of each hike with trails Apex knows."
              : "Keep this page open. Nothing is lost if it stops: you can carry on."
        }
        title={step === "reading" ? "Reading your files" : step === "matching" ? "Finding the trails" : "Importing"}
        total={progress.total}
        unit={step === "reading" ? "file" : "hike"}
      />
    );

  if (step === "stopped") {
    const left = hikes.filter((h) => edits.get(h.key)?.on && !answers.has(h.key)).length;
    const added = [...answers.values()].filter((a) => a === "added").length;
    return (
      <div className="max-w-2xl space-y-6">
        <h2 className="font-display font-bold text-[1.7rem] tracking-[-0.025em]">The import stopped</h2>
        {error && <Notice tone="bad">{error}</Notice>}
        <p className="text-[1.05rem] leading-relaxed">
          {plural(added, "hike is", "hikes are")} in. {left > 0 ? `${plural(left, "is", "are")} left.` : "Your club choice wasn’t saved yet."}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => void save()}>Carry on</Button>
          {added > 0 && (
            <Confirm ask={`Take back ${plural(added, "hike")} from this import?`} onYes={() => undo(batch.current)} yes="Take them back">
              Undo what’s in
            </Confirm>
          )}
          <Button look="plain" onClick={reset}>
            {added > 0 ? "Leave it there" : "Start over"}
          </Button>
        </div>
      </div>
    );
  }

  if (step === "done") return <Done answers={answers} batch={batch.current} clubs={(mine.data ?? []).filter((m) => m.share.imports).map((m) => m.club)} error={error} more={reset} undo={undo} />;

  if (step === "review")
    return (
      <Review
        clubChoice={
          <ClubChoice
            chosen={clubs}
            list={mine.data ?? []}
            onChange={(id, on) => setClubs(new Map(clubs).set(id, on))}
          />
        }
        edits={edits}
        hikes={hikes}
        matches={matches}
        problems={problems}
        repeats={repeats}
        reset={reset}
        rematch={() => void match(hikes)}
        save={() => void save()}
        setEdits={setEdits}
        unmatched={unmatched}
      />
    );

  return (
    <>
      <Choose error={error} onFiles={read} pick={setPlatform} platform={platform} />
      {!!past.data?.length && <Past list={past.data} undo={undo} />}
    </>
  );
}

function Choose({ platform, pick, onFiles, error }: { platform: PlatformId | null; pick: (p: PlatformId | null) => void; onFiles: (f: File[]) => void; error: string | null }) {
  const [over, setOver] = useState(false);
  const chosen = PLATFORMS.find((p) => p.id === platform);
  return (
    <div>
      <p className="-mt-4 max-w-[60ch] text-[1.06rem] text-muted-ink leading-relaxed">
        Bring in the hikes you’ve already done. They stay private to you, and they don’t post to anyone’s feed or change this week’s boards. For now you’ll see them here on the web, not in the iPhone app.
      </p>
      {error && (
        <div className="mt-6">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}
      <div className="mt-9 grid gap-x-14 gap-y-10 lg:grid-cols-[1fr_1.35fr]">
        <fieldset>
          <legend className="font-display font-bold text-[1.4rem] tracking-[-0.02em]">Where are they now?</legend>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {PLATFORMS.map((p) => (
              <label className="press flex min-h-20 cursor-pointer flex-col justify-end rounded-2xl bg-white/45 px-4 py-3.5 ring-1 ring-line transition-[background-color,box-shadow] duration-200 last:odd:col-span-2 hover:bg-white/80 has-checked:bg-forest has-checked:text-paper has-checked:ring-forest has-focus-visible:outline-2 has-focus-visible:outline-climb has-focus-visible:outline-offset-2" key={p.id}>
                <input checked={platform === p.id} className="peer sr-only" name="platform" onChange={() => pick(p.id)} type="radio" />
                <span className="font-display font-bold text-[1.12rem] leading-tight tracking-[-0.01em]">{p.name}</span>
                <span className="mt-0.5 text-[14px] text-muted-ink peer-checked:hidden">{p.short}</span>
                <span className="mt-0.5 hidden text-[14px] text-paper/85 peer-checked:block">{p.short}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          {chosen ? (
            <>
              <h2 className="font-display font-bold text-[1.4rem] tracking-[-0.02em]">Get your files from {chosen.id === "other" ? "it" : chosen.name}</h2>
              <ol className="mt-4 list-decimal space-y-2.5 pl-5 leading-relaxed marker:font-semibold">
                {chosen.steps.map((s) => (
                  <li className="pl-1.5" key={s}>
                    {s}
                  </li>
                ))}
              </ol>
              {chosen.note && <p className="mt-4 text-[15px] text-muted-ink leading-relaxed">{chosen.note}</p>}
              {chosen.help && (
                <p className="mt-2 text-[15px]">
                  <a className="underline underline-offset-4" href={chosen.help} rel="noreferrer" target="_blank">
                    {chosen.name}’s own help
                  </a>
                </p>
              )}
              <label
                className={cn(
                  "relative isolate mt-7 flex min-h-60 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[28px] border-2 border-ink/35 border-dashed bg-[linear-gradient(180deg,#f6ecd8,#f0dcb8)] px-6 pt-8 pb-16 text-center transition-colors hover:border-ink/60 has-focus-visible:outline-2 has-focus-visible:outline-climb",
                  over && "border-climb bg-[linear-gradient(180deg,#fff,#f6ecd8)]",
                )}
                onDragLeave={() => setOver(false)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(true);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(false);
                  onFiles([...e.dataTransfer.files]);
                }}
              >
                <Pines className="absolute -bottom-px left-0 -z-10 h-20 text-forest" count={26} seed="files" />
                <span className={cn(buttonClass(), "transition-transform duration-200", over && "scale-110")}>{over ? "Drop them" : "Choose files"}</span>
                <span className="mt-3 max-w-[40ch] text-[15px] text-ink/80">GPX, TCX, or a ZIP of them. On a computer you can also drop them here.</span>
                <input
                  className="sr-only"
                  multiple
                  onChange={(e) => {
                    const files = [...(e.target.files ?? [])];
                    e.target.value = "";
                    onFiles(files);
                  }}
                  type="file"
                />
              </label>
              <p className="mt-3 text-[15px] text-muted-ink leading-relaxed">
                Your files are read on this device and never uploaded. To find the trails, Apex gets a simplified line of every hike in them, and saves only the ones you import.{" "}
                <a className="underline underline-offset-4" href="/privacy" rel="noreferrer" target="_blank">
                  Privacy Policy
                </a>
              </p>
            </>
          ) : (
            <p className="rounded-2xl bg-raised/60 px-6 py-6 text-muted-ink leading-relaxed">Pick the app or watch you’ve been using, and the steps to get your files show up here.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function Working({ title, note, done, total, unit, cancel, cancelLabel }: { title: string; note: string; done: number; total: number; unit: string; cancel: () => void; cancelLabel: string }) {
  const share = total ? Math.min(1, done / total) : 0;
  return (
    <div className="max-w-2xl">
      <h2 className={HEAD}>{title}</h2>
      <div aria-label={title} aria-valuemax={total} aria-valuemin={0} aria-valuenow={done} className="mt-6" role="progressbar">
        <Climbing share={share} />
      </div>
      <p className="mt-3 font-semibold tabular-nums">
        {count(done)} of {plural(total, unit)}
      </p>
      <p className="mt-1 text-muted-ink leading-relaxed">{note}</p>
      <Button className="mt-6" look="plain" onClick={cancel}>
        {cancelLabel}
      </Button>
    </div>
  );
}

const DOUBTS: Record<Doubt, string> = {
  "other-sport": "The file says this wasn’t a hike",
  "too-fast": "Faster than walking, so it may be a ride or a drive",
  "no-date": "No date in the file, so it may be a plan. It won’t count in clubs",
};
const PROBLEMS: Record<Problem, (n: number) => string> = {
  fit: (n) => `${plural(n, "FIT file")}. Apex can’t read these yet. If the app lets you, export the same hikes as GPX.`,
  route: (n) => `${plural(n, "planned route")}. Only hikes you recorded come in.`,
  "not-gps": (n) => `${plural(n, "file")} with no hike inside.`,
  broken: (n) => `${plural(n, "file")} that can’t be opened. Download ${n === 1 ? "it" : "them"} again and retry.`,
  "too-short": (n) => `${plural(n, "recording")} too short to be a hike.`,
  "too-big": (n) => `${plural(n, "file")} too big to read here. Try a smaller one.`,
  "too-many-points": (n) => `${plural(n, "file")} with too many points to read.`,
};

type Filter = "all" | "in" | "check";

function Review(p: {
  hikes: FoundHike[];
  problems: FileProblem[];
  repeats: number;
  matches: Map<string, Match[]>;
  unmatched: number;
  edits: Map<string, Edit>;
  setEdits: (f: (was: Map<string, Edit>) => Map<string, Edit>) => void;
  save: () => void;
  reset: () => void;
  rematch: () => void;
  clubChoice: ReactNode;
}) {
  const units = useUnits();
  const { hikes, edits, matches } = p;
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(PAGE);
  const chosen = hikes.filter((h) => edits.get(h.key)?.on);
  const unsure = useMemo(() => new Set(hikes.filter((h) => h.doubt || (matches.get(h.key)?.length && !matches.get(h.key)!.some(isSure))).map((h) => h.key)), [hikes, matches]);
  const list = filter === "in" ? chosen : filter === "check" ? hikes.filter((h) => unsure.has(h.key)) : hikes;
  const matched = chosen.filter((h) => edits.get(h.key)?.trail).length;
  const kinds = new Map<Problem, string[]>();
  for (const x of p.problems) kinds.set(x.why, [...(kinds.get(x.why) ?? []), x.file]);
  const change = (key: string, part: Partial<Edit>) => p.setEdits((was) => new Map(was).set(key, { ...was.get(key)!, ...part }));

  const left = kinds.size > 0 && (
    <section className="mt-8">
      <h3 className="font-semibold text-[17px]">Left out</h3>
      <ul className="mt-2 space-y-2">
        {[...kinds].map(([why, files]) => (
          <li className="leading-relaxed" key={why}>
            {PROBLEMS[why](files.length)}
            <details className="text-[14px] text-muted-ink">
              <summary className="inline-block min-h-8 cursor-pointer py-1 underline underline-offset-4">Which</summary>
              <ul className="mt-1 max-h-48 overflow-y-auto break-all">
                {files.slice(0, 500).map((f, i) => (
                  <li key={`${f}-${i}`}>{f}</li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );

  if (!hikes.length)
    return (
      <div className="max-w-2xl">
        <h2 className="font-display font-bold text-[1.7rem] tracking-[-0.025em]">No hikes in there</h2>
        {left}
        <Button className="mt-7" onClick={p.reset}>
          Choose other files
        </Button>
      </div>
    );

  return (
    <div>
      <h2 className="font-display font-bold text-[1.7rem] tracking-[-0.025em]">
        We found {plural(hikes.length, "activity", "activities")}
      </h2>
      <p className="mt-2 max-w-[62ch] text-[1.05rem] text-muted-ink leading-relaxed">
        {plural(matched, "is", "are")} on trails Apex knows. The rest keep the name from your file and stay visible only to you.
        {p.repeats > 0 && ` ${plural(p.repeats, "copy", "copies")} of the same hike left out.`}
      </p>
      {p.unmatched > 0 && (
        <div className="mt-5">
          <Notice action={<Button look="plain" onClick={p.rematch}>Look again</Button>} tone="bad">
            Apex couldn’t look up trails for {plural(p.unmatched, "hike")}. You can still import them.
          </Notice>
        </div>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-line border-b">
        <Tabs
          label="Show"
          onChange={(f) => {
            setFilter(f);
            setShown(PAGE);
          }}
          options={[
            { id: "all", label: `All ${count(hikes.length)}` },
            { id: "in", label: `Chosen ${count(chosen.length)}` },
            ...(unsure.size ? [{ id: "check" as const, label: `Worth a look ${count(unsure.size)}` }] : []),
          ]}
          value={filter}
        />
        <div className="flex gap-4 text-[15px]">
          {(["Choose all", "Choose none"] as const).map((label) => (
            <button
              className="min-h-11 underline underline-offset-4"
              key={label}
              onClick={() =>
                p.setEdits((was) => {
                  const next = new Map(was);
                  for (const h of list) next.set(h.key, { ...next.get(h.key)!, on: label === "Choose all" });
                  return next;
                })
              }
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ul>
        {list.slice(0, shown).map((h) => {
          const e = edits.get(h.key)!;
          const options = matches.get(h.key) ?? [];
          const name = options.find((m) => m.trail_id === e.trail)?.name ?? h.name ?? "Imported hike";
          return (
            <li className={cn("grid grid-cols-[auto_1fr] items-start gap-x-3.5 border-line border-b py-3 sm:grid-cols-[auto_1fr_17rem]", !e.on && "text-muted-ink")} key={h.key}>
              <label className="flex size-11 cursor-pointer items-center justify-center">
                <span className="sr-only">Import {name}</span>
                <input checked={e.on} className="size-[18px] accent-ink" onChange={(x) => change(h.key, { on: x.target.checked })} type="checkbox" />
              </label>
              <div className="min-w-0 py-1">
                <p className="break-words font-semibold">{h.name || "Imported hike"}</p>
                <p className="text-[14px] text-muted-ink tabular-nums">
                  {[h.startedAt ? shortDate(h.startedAt) : "No date", distance(h.km, units), h.gainM === null ? "no climb in the file" : climb(h.gainM, units)].join(", ")}
                </p>
                {h.doubt && <p className="mt-0.5 font-medium text-[14px] text-climb">{DOUBTS[h.doubt]}.</p>}
              </div>
              <div className="col-start-2 sm:col-start-3 sm:pt-0">
                {options.length > 0 ? (
                  <select
                    aria-label={`Trail for ${h.name || "this hike"}`}
                    className="min-h-11 w-full min-w-0 rounded-lg border border-ink/30 bg-white px-3 text-[16px] text-ink sm:text-[15px]"
                    onChange={(x) => change(h.key, { trail: x.target.value || null })}
                    value={e.trail ?? ""}
                  >
                    {options.map((m) => (
                      <option key={m.trail_id} value={m.trail_id}>
                        {m.name}
                      </option>
                    ))}
                    <option value="">Not a listed trail</option>
                  </select>
                ) : (
                  <p className="pb-1 text-[14px] text-muted-ink sm:py-2.5">No trail match</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {list.length > shown && (
        <Button className="mt-5" look="plain" onClick={() => setShown(shown + PAGE * 2)}>
          Show more ({count(list.length - shown)} left)
        </Button>
      )}
      {left}
      {p.clubChoice}
      <div className="sticky bottom-0 z-10 -mx-5 mt-8 flex flex-wrap items-center gap-3 border-line border-t bg-paper px-5 py-4 sm:mx-0 sm:px-0">
        <Button disabled={!chosen.length} onClick={p.save}>
          Import {plural(chosen.length, "hike")}
        </Button>
        <Button look="plain" onClick={p.reset}>
          Cancel
        </Button>
        <p className="basis-full text-[14px] text-muted-ink sm:basis-auto">You can undo the whole import later.</p>
      </div>
    </div>
  );
}

/** Whether a whole history would count, not only hikes since joining. */
const countsAll = (s: Share) => s.imports && s.since === null;

function ClubChoice({ list, chosen, onChange }: { list: { club: MyClub; share: Share }[]; chosen: Map<string, boolean>; onChange: (id: string, on: boolean) => void }) {
  return (
    <section className="mt-9">
      <h3 className="font-display font-bold text-[1.3rem] tracking-[-0.02em]">Who sees them</h3>
      <p className="mt-1 max-w-[60ch] text-[15px] text-muted-ink leading-relaxed">Only you{list.length > 0 && ", unless you pick a club here"}. Friends, feeds and weekly boards in the app don’t change.</p>
      {list.map(({ club, share }) => (
        <Check checked={chosen.get(club.id) ?? countsAll(share)} key={club.id} onChange={(on) => onChange(club.id, on)}>
          Count imported hikes in <strong className="font-semibold">{club.name}</strong>
          {share.since !== null && <span className="text-muted-ink">, along with your other hikes from before you joined{share.imports && ". Newer ones count already"}</span>}
        </Check>
      ))}
    </section>
  );
}

function Done({ answers, batch, clubs, undo, more, error }: { answers: Map<string, Saved>; batch: string; clubs: MyClub[]; undo: (id: string) => Promise<void>; more: () => void; error: string | null }) {
  const summary = useLoad(`after:${batch}`, () => rpc<Summary>("my_hiking_summary"));
  const n = { added: 0, duplicate: 0, overlap: 0, invalid: 0 };
  for (const a of answers.values()) n[a]++;
  const some = n.added > 0;
  useEffect(() => {
    if (some) void celebrate(null);
  }, [some]);
  return (
    <div>
      <p className="mb-6 text-[1.05rem] text-muted-ink leading-relaxed" role="status">
        {n.added ? `${plural(n.added, "hike")} added.` : "Nothing new to add."}
        {n.duplicate > 0 && ` ${count(n.duplicate)} ${n.duplicate === 1 ? "was" : "were"} already here.`}
        {n.overlap > 0 && ` ${count(n.overlap)} matched a hike you already have from the same time.`}
        {n.invalid > 0 && ` ${count(n.invalid)} couldn’t be saved, because the file’s times or distances don’t add up.`}
      </p>
      {error && <Notice tone="bad">{error}</Notice>}
      {summary.data && summary.data.hikes > 0 && <History summary={summary.data} />}
      <div className="mt-10 flex flex-wrap items-start gap-3">
        {clubs[0] ? (
          <Link className={buttonClass()} href={`/clubs/${clubs[0].slug}`}>
            See {clubs[0].name}
          </Link>
        ) : (
          <Link className={buttonClass()} href="/dashboard">
            See all your hikes
          </Link>
        )}
        <Button look="plain" onClick={more}>
          Import more
        </Button>
        {n.added > 0 && (
          <Confirm ask={`Take back the ${plural(n.added, "hike")} from this import? Your other hikes stay.`} onYes={() => undo(batch)} yes="Take them back">
            Undo this import
          </Confirm>
        )}
      </div>
    </div>
  );
}

interface PastImport {
  id: string;
  platform: PlatformId;
  created_at: string;
  hikes: number;
  km: number;
}

function Past({ list, undo }: { list: PastImport[]; undo: (id: string) => Promise<void> }) {
  const units = useUnits();
  return (
    <section className="mt-16">
      <h2 className="font-display font-bold text-[1.5rem] tracking-[-0.02em]">Your imports</h2>
      <ul className="mt-4 border-line border-t">
        {list.map((i) => (
          <li className="flex flex-wrap items-center gap-x-6 gap-y-2 border-line border-b py-3" key={i.id}>
            <div className="min-w-0 flex-1 basis-60">
              <p className="font-semibold">
                {plural(i.hikes, "hike")} from {i.platform === "apple" ? "Apple Health" : i.platform === "other" ? "another app" : PLATFORMS.find((p) => p.id === i.platform)?.name}
              </p>
              <p className="text-[14px] text-muted-ink">
                {shortDate(i.created_at)}, {distance(i.km, units)}
              </p>
            </div>
            <Confirm ask={`Take back ${plural(i.hikes, "hike")}? Their rankings go too, unless you hiked the trail another time.`} onYes={() => undo(i.id)} yes="Take them back">
              Undo
            </Confirm>
          </li>
        ))}
      </ul>
    </section>
  );
}
