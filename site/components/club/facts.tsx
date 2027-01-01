"use client";

import { AppWindow, Check, Copy } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Area, Button } from "@/components/account/ui";
import { buttonClass } from "@/lib/look";
import { effort, PACES, TERRAIN, SHAPES, type Route, type Told } from "@/lib/club";
import { climb, dayName, length, plural, useUnits } from "@/lib/units";
import { cn } from "@/lib/utils";
import { tellAgain } from "@/lib/words";

const TONE = ["text-d1", "text-d2", "text-d3", "text-d4", "text-d5"];

/** A peak in the app's own effort color. The word beside it says the same. */
export function EffortMark({ level, className }: { level: number | null; className?: string }) {
  return (
    <svg aria-hidden className={cn("inline-block size-[15px] shrink-0", level == null ? "text-faint" : TONE[level], className)} viewBox="0 0 16 16">
      <path d="M1 14 6.200 4.500 8.800 8.600 10.700 6 15 14Z" fill={level == null ? "none" : "currentColor"} stroke="currentColor" strokeLinejoin="round" strokeWidth="1.500" />
    </svg>
  );
}

type Numbers = Pick<Route, "distance_m" | "gain_m" | "level" | "pace" | "shape">;

/** Distance, climb and effort in one line, the app's colors. Nothing unknown is made to look known. */
export function Numbers({ of: r, className, pace = true }: { of: Numbers; className?: string; pace?: boolean }) {
  const u = useUnits();
  return (
    <p className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px]", className)}>
      <span className="font-semibold text-distance tabular-nums">{length(r.distance_m, u)}</span>
      <span className="font-semibold text-climb tabular-nums">{r.gain_m == null ? <span className="font-medium text-muted-ink">Climb not known</span> : `↑ ${climb(r.gain_m, u)}`}</span>
      <span className="inline-flex items-center gap-1.5">
        <EffortMark level={r.level} /> {effort(r.level)}
      </span>
      {pace && r.pace && <span className="text-muted-ink">{PACES[r.pace]}</span>}
    </p>
  );
}

/** The same facts as large figures, for the page about one route or outing. */
export function BigNumbers({ of: r, dark = false }: { of: Numbers; dark?: boolean }) {
  const u = useUnits();
  const soft = dark ? "text-paper/80" : "text-muted-ink";
  const big = "font-display font-extrabold text-[clamp(1.7rem,7vw,2.6rem)] leading-none tracking-[-0.035em] tabular-nums";
  return (
    <dl className="flex flex-wrap gap-x-9 gap-y-5">
      <div className="flex flex-col-reverse gap-1.5">
        <dt className={cn("text-[14.5px]", soft)}>Distance</dt>
        <dd className={big}>{length(r.distance_m, u)}</dd>
      </div>
      <div className="flex flex-col-reverse gap-1.5">
        <dt className={cn("text-[14.5px]", soft)}>Climb</dt>
        <dd className={big}>{r.gain_m == null ? "Not known" : climb(r.gain_m, u)}</dd>
      </div>
      <div className="flex flex-col-reverse gap-1.5">
        <dt className={cn("text-[14.5px]", soft)}>Estimated effort</dt>
        <dd className={cn(big, "flex items-center gap-2.5")}>
          <EffortMark className={cn("size-[0.8em]", dark && "text-paper")} level={r.level} /> {effort(r.level)}
        </dd>
      </div>
    </dl>
  );
}

export function Ground({ of: r }: { of: Pick<Route, "pace" | "shape" | "terrain" | "warnings"> }) {
  const rows: [string, ReactNode][] = [
    ["Pace", r.pace ? PACES[r.pace] : "Not set"],
    ["Shape", SHAPES[r.shape]],
    ["Terrain", r.terrain.length ? r.terrain.map((t) => TERRAIN[t]).join(", ") : "Not set"],
  ];
  return (
    <div>
      <dl className="divide-y divide-line border-line border-y text-[15.5px]">
        {rows.map(([k, v]) => (
          <div className="flex gap-4 py-3" key={k}>
            <dt className="w-24 shrink-0 text-muted-ink">{k}</dt>
            <dd className="min-w-0 font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {r.warnings && <Warning>{r.warnings}</Warning>}
    </div>
  );
}

export function Warning({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 rounded-2xl bg-d4/12 px-4 py-3 text-[15.5px] leading-relaxed ring-1 ring-d4/40">
      <strong className="font-semibold">Leader’s warning: </strong>
      <span className="break-words">{children}</span>
    </p>
  );
}

/** What the group said, or why nothing shows yet. */
export function Again({ told, led, className }: { told: Told; led?: number; className?: string }) {
  const text = tellAgain(told);
  return <p className={cn("text-[15px]", !text && "text-muted-ink", className)}>{text ? `${text}.` : led ? "Would repeat: shows once five members have answered." : "The club hasn’t led this one yet."}</p>;
}

export function Led({ led, last }: { led: number; last: string | null }) {
  if (!led) return null;
  return (
    <>
      Led {plural(led, "time")}
      {last && `, last on ${dayName(last)}`}
    </>
  );
}

/** Lets someone read and change the words before they're copied. Nothing is sent. */
export function CopyText({ text, label = "Copy a summary", id, hint }: { text: string; label?: string; id: string; hint: string }) {
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState(text);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  if (!open)
    return (
      <button
        className={buttonClass("plain")}
        onClick={() => {
          setWords(text);
          setCopied(null);
          setOpen(true);
        }}
        type="button"
      >
        <Copy aria-hidden className="size-4" /> {label}
      </button>
    );
  return (
    <div className="basis-full rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
      <Area hint={hint} id={id} label="Read it over first" onChange={(e) => setWords(e.target.value)} rows={9} value={words} />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <CopyButton onDone={setCopied} text={words} />
        <Button look="plain" onClick={() => setOpen(false)}>
          Close
        </Button>
        <span className="text-[14px] text-muted-ink" role="status">
          {copied === "no" ? "Your browser wouldn’t copy it. Select the text and copy it yourself." : copied === "yes" ? "Copied. Paste it into your club’s email." : ""}
        </span>
      </div>
    </div>
  );
}

export function CopyButton({ text, children = "Copy", onDone }: { text: string; children?: string; onDone?: (how: "yes" | "no") => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          onDone?.("yes");
          setTimeout(() => setCopied(false), 2500);
        } catch {
          onDone?.("no");
        }
      }}
    >
      {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />} {copied ? "Copied" : children}
    </Button>
  );
}

/** Only where the app could be: an iPhone. It asks first, and the page stays here if the app isn't installed. */
export function OpenInApex({ path }: { path: string }) {
  return (
    <a className={buttonClass("plain", "hidden supports-[-webkit-touch-callout:none]:inline-flex")} href={`apex://${path}`}>
      <AppWindow aria-hidden className="size-4" /> Open in Apex
    </a>
  );
}
