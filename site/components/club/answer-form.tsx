"use client";

import { useRef, useState, type FormEvent } from "react";

import { Area, Ask, Button, Chip, Choice, Confirm, Field, Notice } from "@/components/account/ui";
import type { MyAnswer, OutingPage } from "@/lib/club";
import { length, lengthText, typedLength, useUnits } from "@/lib/units";
import { useDo } from "@/lib/useDo";

import { celebrate } from "./parts/bits";

const AGAIN = { yes: "Yes", maybe: "Maybe", no: "No" } as const;
const FELT = { easier: "Easier", right: "About right", harder: "Harder" } as const;
const REASONS = { pace: "Pace", footing: "Footing", steep: "Steep parts", crossings: "Crossings", conditions: "Conditions" } as const;
const WENT = { full: "You did the whole route", partial: "You did part of it", skipped: "You didn’t go" } as const;

/** One member's answer about one outing: three taps at most, and everything after the first is optional. */
export function AnswerForm({ outing: o }: { outing: OutingPage }) {
  const u = useUnits();
  const { run, busy, error, setError } = useDo();
  const was = o.answer;
  const [open, setOpen] = useState(!was || was.check);
  const [attended, setAttended] = useState<MyAnswer["attended"] | null>(was?.attended ?? null);
  const [part, setPart] = useState(lengthText(was?.partial_m, u));
  const [again, setAgain] = useState(was?.again ?? null);
  const [felt, setFelt] = useState(was?.felt ?? null);
  const [reasons, setReasons] = useState<string[]>(was?.reasons ?? []);
  const [note, setNote] = useState(was?.note ?? "");
  const [writing, setWriting] = useState(!!was?.note);
  const button = useRef<HTMLButtonElement>(null);
  const whole = o.done!.distance_m;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!attended) return setError("Pick one first.");
    const partial_m = attended === "partial" && part.trim() ? typedLength(part, u) : null;
    if (attended === "partial" && part.trim() && partial_m === null) return setError("Type the distance as a number, or leave it empty.");
    if (partial_m !== null && partial_m > whole) return setError(`The whole outing was ${length(whole, u)}.`);
    const spot = button.current;
    const done = await run("answer_club_hike", { p_hike: o.id, p_version: was?.version ?? null, p: { attended, partial_m, again, felt, reasons, note } });
    if (done.ok && !was && attended !== "skipped") void celebrate(spot);
  }

  const head = (text: string) => (
    <h2 className="font-display font-extrabold text-[clamp(1.6rem,5vw,2.1rem)] leading-[1.05] tracking-[-0.03em]" id="answer">
      {text}
    </h2>
  );

  if (!open && was)
    return (
      <>
        {head("Your answer")}
        <dl className="mt-4 divide-y divide-line border-line border-y text-[16px]">
          {[
            ["You", `${WENT[was.attended]}${was.partial_m ? `, ${length(was.partial_m, u)}` : ""}`],
            was.again && ["Again?", AGAIN[was.again]],
            was.felt && ["Compared", `${FELT[was.felt]}${was.reasons.length ? `: ${was.reasons.map((r) => REASONS[r as keyof typeof REASONS].toLowerCase()).join(", ")}` : ""}`],
            was.note && ["To the leader", was.note],
          ]
            .filter((x): x is string[] => !!x)
            .map(([k, v]) => (
              <div className="flex gap-4 py-3" key={k}>
                <dt className="w-28 shrink-0 text-muted-ink">{k}</dt>
                <dd className="min-w-0 whitespace-pre-line break-words font-medium">{v}</dd>
              </div>
            ))}
        </dl>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button look="plain" onClick={() => setOpen(true)}>
            Edit my answer
          </Button>
          <Confirm ask="Your answer and any note to the leader are deleted. Figures that used it are hidden until next week’s." onYes={async () => void (await run("withdraw_answer", { p_hike: o.id }))} yes="Take it back">
            Take it back
          </Confirm>
        </div>
        {error && (
          <div className="mt-4">
            <Notice tone="bad">{error}</Notice>
          </div>
        )}
      </>
    );

  return (
    <form className="space-y-7" noValidate onSubmit={save}>
      {head(was ? "Edit your answer" : "Were you there?")}
      {was?.check && <Notice>The leader changed this outing after you answered{o.done!.correction ? `: “${o.done!.correction}”` : ""}. Check your answer still fits, then save it.</Notice>}
      <fieldset className="space-y-2.5">
        <legend className="sr-only">Did you go?</legend>
        <Choice checked={attended === "full"} name="went" onChange={() => setAttended("full")} title="I did the whole route" value="full">
          {length(whole, u)}
        </Choice>
        <Choice checked={attended === "partial"} name="went" onChange={() => setAttended("partial")} title="I did part of it" value="partial" />
        <Choice checked={attended === "skipped"} name="went" onChange={() => setAttended("skipped")} title="I didn’t go" value="skipped" />
      </fieldset>
      {attended === "partial" && (
        <div className="max-w-60">
          <Field hint="Leave it empty if you’re not sure. We won’t guess." id="part" inputMode="decimal" label={`About how far? (${u})`} maxLength={6} onChange={(e) => setPart(e.target.value)} value={part} />
        </div>
      )}
      {attended === "full" && (
        <Ask legend="Would you do this route again?">
          {(Object.keys(AGAIN) as (keyof typeof AGAIN)[]).map((k) => (
            <Chip key={k} on={again === k} onClick={() => setAgain(again === k ? null : k)}>
              {AGAIN[k]}
            </Chip>
          ))}
        </Ask>
      )}
      {attended && attended !== "skipped" && (
        <Ask legend="How did it compare with the description?">
          {(Object.keys(FELT) as (keyof typeof FELT)[]).map((k) => (
            <Chip key={k} on={felt === k} onClick={() => setFelt(felt === k ? null : k)}>
              {FELT[k]}
            </Chip>
          ))}
        </Ask>
      )}
      {attended && attended !== "skipped" && (felt === "easier" || felt === "harder") && (
        <Ask legend="Because of (optional)">
          {(Object.keys(REASONS) as (keyof typeof REASONS)[]).map((k) => (
            <Chip key={k} on={reasons.includes(k)} onClick={() => setReasons(reasons.includes(k) ? reasons.filter((r) => r !== k) : [...reasons, k])}>
              {REASONS[k]}
            </Chip>
          ))}
        </Ask>
      )}
      {attended &&
        (writing ? (
          <Area hint="Goes to the leader who ran this outing, with your name. Other members, leaders and admins can’t read it. They can delete it, or report it to Apex." id="leader-note" label="Note to the leader" maxLength={500} onChange={(e) => setNote(e.target.value)} value={note} />
        ) : (
          <button className="min-h-11 text-[15.5px] underline underline-offset-4" onClick={() => setWriting(true)} type="button">
            Add a private note to the leader
          </button>
        ))}
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="flex flex-wrap gap-3">
        <button aria-busy={!!busy || undefined} className="press min-h-12 w-full rounded-full bg-ink px-7 font-semibold text-[16px] text-paper hover:bg-ink-2 disabled:opacity-50 sm:w-auto" disabled={!!busy || !attended} ref={button} type="submit">
          {busy ? "Saving…" : "Save my answer"}
        </button>
        {was && !was.check && (
          <Button look="plain" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        )}
      </div>
      <p className="max-w-[58ch] text-[14.5px] text-muted-ink leading-relaxed">Your answer never shows with your name. Members see totals, once at least five people have answered, updated weekly. Five is a start, not a promise that nobody could guess. It doesn’t touch your own ranking or climb.</p>
    </form>
  );
}
