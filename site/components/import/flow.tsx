"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Button, Choice, Field, Notice, Tabs } from "@/components/account/ui";
import { CatalogSearch } from "@/components/club/catalog-search";
import { celebrate } from "@/components/club/parts/bits";
import { Pines } from "@/components/club/parts/poster";
import { carry } from "@/lib/carry";
import type { ClubRef } from "@/lib/club";
import { countStep } from "@/lib/count";
import type { Doubt, FileProblem, FoundHike } from "@/lib/import/hikes";
import { PLATFORMS, type PlatformId } from "@/lib/import/platforms";
import { readFiles, WHY } from "@/lib/import/reader";
import { saveAll, type Row, type Saved } from "@/lib/import/send";
import { buttonClass, HEAD } from "@/lib/look";
import { climb, count, length, plural, shortDate, useUnits } from "@/lib/units";
import { askFor } from "@/lib/useDo";
import { cn } from "@/lib/utils";

import { Climbing } from "./climbing";
import { FileInput } from "./file-input";
import { Outline } from "./outline";

interface Edit {
  on: boolean;
  kind: "hike" | "plan";
  title: string;
  day: string;
  trail: { id: string; name: string } | null;
}
type Step = { name: "choose" | "reading" | "review" | "done" } | { name: "saving"; done: number; total: number };
const PAGE = 40;

export function ImportFlow({ leads }: { leads: ClubRef[] }) {
  const [step, setStep] = useState<Step>({ name: "choose" });
  const [platform, setPlatform] = useState<PlatformId>("other");
  const [progress, setProgress] = useState({ done: 0, total: 1 });
  const [hikes, setHikes] = useState<FoundHike[]>([]);
  const [problems, setProblems] = useState<FileProblem[]>([]);
  const [twice, setTwice] = useState(0);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [answers, setAnswers] = useState<Record<string, Saved>>({});
  const [error, setError] = useState<string | null>(null);
  const stop = useRef<() => void>(() => undefined);
  const halted = useRef(false);
  const saving = step.name === "saving";

  useEffect(
    () => () => {
      stop.current();
      halted.current = true;
    },
    [],
  );
  useEffect(() => {
    if (!saving) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saving]);

  function reset() {
    stop.current();
    setHikes([]);
    setProblems([]);
    setEdits({});
    setAnswers({});
    setError(null);
    setStep({ name: "choose" });
  }

  function read(files: File[]) {
    if (!files.length) return;
    reset();
    countStep("import_started");
    setProgress({ done: 0, total: files.length });
    setStep({ name: "reading" });
    stop.current = readFiles(files, {
      news: (done, total) => setProgress({ done, total }),
      done: (found, bad, copies) => {
        setHikes(found);
        setProblems(bad);
        setTwice(copies);
        setEdits(Object.fromEntries(found.map((h) => [h.key, { on: h.doubt === null, kind: h.planned ? "plan" : "hike", title: h.name, day: h.day ?? "", trail: null }])));
        setStep({ name: "review" });
        if (!found.length) countStep("import_failed");
      },
      failed: () => {
        countStep("import_failed");
        setError("Your browser stopped reading the files. Try fewer at a time.");
        setStep({ name: "choose" });
      },
    });
  }

  const row = (h: FoundHike, both: boolean): Row => {
    const e = edits[h.key]!;
    return { fingerprint: h.key, provider: platform, kind: e.kind, title: e.title, hiked_on: e.kind === "hike" ? e.day || null : null, distance_m: Math.round(h.km * 1000), gain_m: h.gainM, trail_id: e.trail?.id ?? null, ...(both && { keep_both: true }) };
  };

  /** Sends what's chosen and has no final answer yet, so pressing it again carries on. */
  async function save(only?: FoundHike[], both = false) {
    const left = only ?? hikes.filter((h) => edits[h.key]!.on && !answers[h.key]);
    setError(null);
    halted.current = false;
    let done = 0;
    setStep({ name: "saving", done, total: left.length });
    const wrong = await saveAll(
      (rows) => askFor<Saved[]>("save_imports", { p_rows: rows }),
      left.map((h) => row(h, both)),
      (some) => {
        done += some.length;
        setAnswers((was) => ({ ...was, ...Object.fromEntries(some.map((a) => [a.fingerprint, a])) }));
        setStep({ name: "saving", done, total: left.length });
      },
      () => halted.current,
    );
    if (wrong || halted.current) {
      setError(wrong ?? "You stopped it. What’s in stays in, and you can carry on.");
      countStep("import_failed");
      return setStep({ name: "review" });
    }
    countStep("import_done");
    setStep({ name: "done" });
  }

  if (step.name === "reading") return <Working cancel={reset} cancelLabel="Cancel" done={progress.done} note="This happens on your own device. The files aren’t uploaded." title="Reading your files" total={progress.total} unit="file" />;
  if (step.name === "saving") return <Working cancel={() => void (halted.current = true)} cancelLabel="Stop here" done={step.done} note="Keep this page open. If it stops, nothing is lost: you can carry on." title="Saving" total={step.total} unit="hike" />;
  if (step.name === "done") return <Done answers={answers} again={(h) => void save([h], true)} hikes={hikes} reset={reset} skip={(h) => setAnswers({ ...answers, [h.key]: { ...answers[h.key]!, status: "already" } })} />;
  if (step.name === "review")
    return <Review answers={answers} edits={edits} error={error} hikes={hikes} leads={leads} platform={platform} problems={problems} reset={reset} save={() => void save()} setEdit={(key, more) => setEdits({ ...edits, [key]: { ...edits[key]!, ...more } })} setEdits={setEdits} setPlatform={setPlatform} twice={twice} />;
  return <Choose error={error} onFiles={read} pick={setPlatform} platform={platform} />;
}

function Working({ title, note, done, total, unit, cancel, cancelLabel }: { title: string; note: string; done: number; total: number; unit: string; cancel: () => void; cancelLabel: string }) {
  return (
    <div className="max-w-2xl">
      <h2 className={HEAD}>{title}</h2>
      <div aria-label={title} aria-valuemax={total} aria-valuemin={0} aria-valuenow={done} className="mt-6" role="progressbar">
        <Climbing share={total ? Math.min(1, done / total) : 0} />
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

function Choose({ platform, pick, onFiles, error }: { platform: PlatformId; pick: (p: PlatformId) => void; onFiles: (f: File[]) => void; error: string | null }) {
  const [over, setOver] = useState(false);
  const chosen = PLATFORMS.find((p) => p.id === platform)!;
  return (
    <div>
      <p className="-mt-4 max-w-[60ch] text-[1.06rem] text-muted-ink leading-relaxed">Bring in hikes you’ve already done. Only you see them. They don’t post anywhere or change anyone’s boards.</p>
      {error && (
        <div className="mt-6">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}
      <label
        className={cn(
          "relative isolate mt-8 flex min-h-64 max-w-3xl cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[28px] border-2 border-ink/35 border-dashed bg-[#f4e6ca] px-6 pt-8 pb-16 text-center transition-colors hover:border-ink/60 has-focus-visible:outline-2 has-focus-visible:outline-climb",
          over && "border-climb bg-white",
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
        <span className={buttonClass("main", "min-h-12 px-7 text-[16px]")}>{over ? "Drop them" : "Choose files"}</span>
        <span className="mt-3 max-w-[40ch] text-[15px] text-ink/80">GPX, TCX, or a ZIP of them. On a computer you can drop them here.</span>
        <FileInput multiple onFiles={onFiles} />
      </label>
      <p className="mt-4 max-w-[62ch] text-[15px] text-muted-ink leading-relaxed">
        Files are read on this device and never uploaded. Apex saves only the name, day, distance and climb of the hikes you pick, not where you walked.{" "}
        <a className="underline underline-offset-4" href="/privacy" rel="noreferrer" target="_blank">
          Privacy Policy
        </a>
      </p>
      <section aria-labelledby="how" className="mt-14 border-line border-t pt-8">
        <h2 className="font-display font-bold text-[1.5rem] tracking-[-0.025em]" id="how">
          How to get your files
        </h2>
        <p className="mt-1 text-[15.5px] text-muted-ink">Apex can’t fetch them for you. You download them from the other app, then choose them here.</p>
        <div className="mt-4">
          <Tabs label="App" onChange={pick} options={PLATFORMS.map((p) => ({ id: p.id, label: p.name }))} value={platform} />
        </div>
        <ol className="mt-5 max-w-[62ch] list-decimal space-y-2 pl-5 leading-relaxed marker:font-semibold">
          {chosen.steps.map((s) => (
            <li className="pl-1.5" key={s}>
              {s}
            </li>
          ))}
        </ol>
        {chosen.note && <p className="mt-4 max-w-[62ch] text-[15px] text-muted-ink leading-relaxed">{chosen.note}</p>}
        {chosen.help && (
          <p className="mt-2 text-[15px]">
            <a className="inline-flex min-h-11 items-center underline underline-offset-4" href={chosen.help} rel="noreferrer" target="_blank">
              {chosen.name}’s own help
            </a>
          </p>
        )}
      </section>
    </div>
  );
}

const DOUBTS: Record<Doubt, string> = {
  "other-sport": "The file says this wasn’t a hike.",
  "too-fast": "Faster than walking, so it may be a ride or a drive.",
  "no-date": "No day in the file. Was it a hike you did, or a plan?",
  planned: "A planned route. It only counts as a hike if you walked it.",
};

function Review(p: {
  hikes: FoundHike[];
  problems: FileProblem[];
  twice: number;
  edits: Record<string, Edit>;
  answers: Record<string, Saved>;
  setEdit: (key: string, more: Partial<Edit>) => void;
  setEdits: (e: Record<string, Edit>) => void;
  save: () => void;
  reset: () => void;
  error: string | null;
  leads: ClubRef[];
  platform: PlatformId;
  setPlatform: (p: PlatformId) => void;
}) {
  const u = useUnits();
  const [open, setOpen] = useState<string | null>(p.hikes.length === 1 ? p.hikes[0]!.key : null);
  const [shown, setShown] = useState(PAGE);
  const left = p.hikes.filter((h) => p.edits[h.key]!.on && !p.answers[h.key]);
  const saved = Object.keys(p.answers).length;
  if (!p.hikes.length)
    return (
      <div className="max-w-2xl">
        <h2 className={HEAD}>No hikes in there</h2>
        <LeftOut problems={p.problems} />
        <Button className="mt-7" onClick={p.reset}>
          Choose other files
        </Button>
      </div>
    );
  const all = (on: boolean) => p.setEdits(Object.fromEntries(Object.entries(p.edits).map(([k, e]) => [k, { ...e, on }])));
  return (
    <div className="max-w-3xl">
      <h2 className={HEAD}>{p.hikes.length === 1 ? "Is this right?" : `${count(p.hikes.length)} in your files`}</h2>
      <p className="mt-2 text-[16px] text-muted-ink leading-relaxed">
        Nothing is saved yet. Check each one, and untick what you don’t want.{p.twice > 0 && ` ${plural(p.twice, "copy", "copies")} of the same hike left out.`}
      </p>
      {p.error && (
        <div className="mt-5">
          <Notice tone="bad">
            {p.error} {saved > 0 && `${plural(saved, "hike is", "hikes are")} in so far.`}
          </Notice>
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <label className="flex items-center gap-3 text-[15px]">
          From
          <select className="min-h-11 rounded-xl border border-ink/30 bg-white px-3 text-[16px]" onChange={(e) => p.setPlatform(e.target.value as PlatformId)} value={p.platform}>
            {PLATFORMS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        {p.hikes.length > 1 && (
          <div className="flex gap-5 text-[15px]">
            <button className="min-h-11 underline underline-offset-4" onClick={() => all(true)} type="button">
              Tick all
            </button>
            <button className="min-h-11 underline underline-offset-4" onClick={() => all(false)} type="button">
              Untick all
            </button>
          </div>
        )}
      </div>
      <ul className="mt-3 divide-y divide-line border-line border-y">
        {p.hikes.slice(0, shown).map((h) => {
          const e = p.edits[h.key]!;
          const name = e.title || "No name";
          const isIn = !!p.answers[h.key];
          return (
            <li className={cn("py-3.5", isIn && "opacity-55")} key={h.key}>
              <div className="flex items-center gap-2 sm:gap-4">
                <label className="-ml-2.5 flex size-11 shrink-0 cursor-pointer items-center justify-center">
                  <span className="sr-only">Save {name}</span>
                  <input checked={e.on || isIn} className="size-5 accent-forest" disabled={isIn} onChange={(x) => p.setEdit(h.key, { on: x.target.checked })} type="checkbox" />
                </label>
                <Outline className="hidden size-14 shrink-0 min-[380px]:block" line={h.line} />
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold text-[16.5px] leading-snug">{name}</p>
                  <p className="text-[15px] tabular-nums">{[e.kind === "plan" ? "Plan" : e.day ? shortDate(e.day) : "No day", length(h.km * 1000, u), h.gainM === null ? "no heights" : `↑ ${climb(h.gainM, u)}`].join(", ")}</p>
                  {e.trail && <p className="break-words text-[14.5px] text-muted-ink">On {e.trail.name}</p>}
                  {h.doubt && <p className="text-[14.5px] text-climb">{DOUBTS[h.doubt]}</p>}
                  {h.jumps > 0 && <p className="text-[14.5px] text-muted-ink">{plural(h.jumps, "GPS jump")} left out of the distance.</p>}
                </div>
                {!isIn && (
                  <Button aria-expanded={open === h.key} look="plain" onClick={() => setOpen(open === h.key ? null : h.key)}>
                    {open === h.key ? "Done" : "Edit"}
                    <span className="sr-only"> {name}</span>
                  </Button>
                )}
              </div>
              {open === h.key && !isIn && <EditOne e={e} h={h} leads={p.leads} set={(more) => p.setEdit(h.key, more)} />}
            </li>
          );
        })}
      </ul>
      {p.hikes.length > shown && (
        <Button className="mt-5" look="plain" onClick={() => setShown(shown + PAGE * 2)}>
          Show more ({count(p.hikes.length - shown)} left)
        </Button>
      )}
      <LeftOut problems={p.problems} />
      <div className="sticky bottom-0 z-10 -mx-5 mt-8 flex flex-wrap items-center gap-3 border-line border-t bg-paper px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:mx-0 sm:px-0">
        <Button disabled={!left.length} onClick={p.save}>
          {saved ? "Carry on, " : "Save "}
          {saved ? `${count(left.length)} left` : `${count(left.length)} just for me`}
        </Button>
        <Button look="plain" onClick={p.reset}>
          {saved ? "Leave it there" : "Cancel"}
        </Button>
      </div>
    </div>
  );
}

function EditOne({ h, e, set, leads }: { h: FoundHike; e: Edit; set: (more: Partial<Edit>) => void; leads: ClubRef[] }) {
  const router = useRouter();
  const [club, setClub] = useState(leads[0]?.slug ?? "");
  const use = (what: "routes" | "outings") => {
    carry({ name: e.title, distance_m: Math.round(h.km * 1000), gain_m: h.gainM, shape: h.shape, day: e.kind === "hike" ? e.day || null : null });
    router.push(`/clubs/${club}/${what}/new`);
  };
  return (
    <div className="mt-4 mb-2 space-y-6 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
      <div className="flex gap-5">
        <Outline className="size-28 shrink-0 rounded-xl bg-paper" line={h.line} />
        <dl className="min-w-0 space-y-1 text-[15px]">
          <div>
            <dt className="inline text-muted-ink">File: </dt>
            <dd className="inline break-all">{h.file}</dd>
          </div>
          <div>
            <dt className="inline text-muted-ink">Shape: </dt>
            <dd className="inline">{{ loop: "loop", "out-and-back": "out and back", "point-to-point": "one way" }[h.shape]}, a guess</dd>
          </div>
        </dl>
      </div>
      <fieldset className="grid gap-2.5 sm:grid-cols-2">
        <legend className="sr-only">What is it?</legend>
        <Choice checked={e.kind === "hike"} name={`kind-${h.key}`} onChange={() => set({ kind: "hike" })} title="A hike I did" value="hike" />
        <Choice checked={e.kind === "plan"} name={`kind-${h.key}`} onChange={() => set({ kind: "plan" })} title="Only a plan" value="plan" />
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <Field id={`title-${h.key}`} label="Name" maxLength={80} onChange={(x) => set({ title: x.target.value })} value={e.title} />
        {e.kind === "hike" && <Field hint={h.day ? "Worked out from the file’s clock." : undefined} id={`day-${h.key}`} label="Day" onChange={(x) => set({ day: x.target.value })} type="date" value={e.day} />}
      </div>
      {e.trail ? (
        <p className="text-[15px]">
          Trail: <strong className="font-semibold">{e.trail.name}</strong>{" "}
          <button className="min-h-11 px-1 underline underline-offset-4" onClick={() => set({ trail: null })} type="button">
            Take it off
          </button>
        </p>
      ) : (
        <CatalogSearch hint="Link it and you can rank it in the app. Apex won’t guess." id={`find-${h.key}`} label="Which trail was it? (optional)" onPick={(t) => set({ trail: { id: t.id, name: t.name } })} />
      )}
      {leads.length > 0 && (
        <div className="border-line border-t pt-5">
          <p className="font-semibold text-[15px]">Or use it for a club you lead</p>
          <p className="mt-1 text-[14.5px] text-muted-ink leading-snug">Only its name, distance, climb and shape go into the form. You check it there before anyone sees it.</p>
          <div className="mt-3 flex flex-wrap gap-2.5">
            {leads.length > 1 && (
              <select aria-label="Club" className="min-h-11 max-w-full rounded-xl border border-ink/30 bg-white px-3 text-[16px]" onChange={(x) => setClub(x.target.value)} value={club}>
                {leads.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <Button look="plain" onClick={() => use("routes")}>
              Make a route
            </Button>
            <Button look="plain" onClick={() => use("outings")}>
              Make an outing
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function LeftOut({ problems }: { problems: FileProblem[] }) {
  if (!problems.length) return null;
  const kinds = [...new Set(problems.map((p) => p.why))];
  return (
    <section aria-labelledby="left" className="mt-8">
      <h3 className="font-semibold text-[17px]" id="left">
        {plural(problems.length, "file")} left out
      </h3>
      <ul className="mt-2 space-y-3">
        {kinds.map((why) => {
          const files = problems.filter((p) => p.why === why).map((p) => p.file);
          return (
            <li className="text-[15.5px] leading-relaxed" key={why}>
              {WHY[why]}
              <span className="block break-all text-[14.5px] text-muted-ink">
                {files.slice(0, 5).join(", ")}
                {files.length > 5 && `, and ${count(files.length - 5)} more`}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Done({ answers, hikes, again, skip, reset }: { answers: Record<string, Saved>; hikes: FoundHike[]; again: (h: FoundHike) => void; skip: (h: FoundHike) => void; reset: () => void }) {
  const u = useUnits();
  const of = (s: Saved["status"]) => hikes.filter((h) => answers[h.key]?.status === s);
  const [added, already, like, invalid] = [of("added"), of("already"), of("like"), of("invalid")];
  const some = added.length > 0;
  useEffect(() => {
    if (some) void celebrate(null);
  }, [some]);
  return (
    <div className="max-w-3xl">
      <h2 className={HEAD} role="status">
        {added.length ? `${plural(added.length, "hike")} saved` : like.length ? "One thing to sort out" : "Nothing new to save"}
      </h2>
      {already.length > 0 && <p className="mt-2 text-[16px] text-muted-ink">{plural(already.length, "was", "were")} here already.</p>}
      {invalid.length > 0 && (
        <p className="mt-2 text-[16px] text-d5">
          {plural(invalid.length, "one", "ones")} couldn’t be saved, because the day, distance or climb can’t be right: {invalid.map((h) => h.name || h.file).join(", ")}.
        </p>
      )}
      {like.length > 0 && (
        <section aria-labelledby="like" className="mt-8">
          <h3 className="font-display font-bold text-[1.5rem] tracking-[-0.025em]" id="like">
            The same hike twice?
          </h3>
          <p className="mt-1 max-w-[60ch] text-[15.5px] text-muted-ink leading-relaxed">You already have a hike around that day and about that long. These aren’t saved unless you say they’re different.</p>
          <ul className="mt-4 space-y-3">
            {like.map((h) => {
              const was = answers[h.key]!.like!;
              return (
                <li className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5" key={h.key}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <p className="text-[15.5px]">
                      <span className="block text-[14px] text-muted-ink">In this file</span>
                      <strong className="break-words font-semibold">{h.name || "No name"}</strong>
                      <span className="block">{[h.day && shortDate(h.day), length(h.km * 1000, u)].filter(Boolean).join(", ")}</span>
                    </p>
                    <p className="text-[15.5px]">
                      <span className="block text-[14px] text-muted-ink">{was.kind === "import" ? "Already imported" : "Already in Apex"}</span>
                      <strong className="break-words font-semibold">{was.title}</strong>
                      <span className="block">{[was.hiked_on && shortDate(was.hiked_on), was.distance_m !== null && length(was.distance_m, u)].filter(Boolean).join(", ")}</span>
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2.5">
                    <Button onClick={() => skip(h)}>Same hike, skip it</Button>
                    <Button look="plain" onClick={() => again(h)}>
                      Different, keep both
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <div className="mt-9 flex flex-wrap gap-3">
        <Link className={buttonClass()} href="/dashboard">
          See my hikes
        </Link>
        <Button look="plain" onClick={reset}>
          Import more
        </Button>
      </div>
    </div>
  );
}
