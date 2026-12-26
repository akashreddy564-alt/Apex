"use client";

import Link from "next/link";
import { useState } from "react";

import { Button, buttonClass, Notice } from "@/components/account/ui";
import type { Period } from "@/lib/clubs";
import { confirmOuting, outings, whoCame, type OutingRow } from "@/lib/outings";
import { plain, rpc } from "@/lib/supabase";
import { distance, plural, shortDate, useUnits } from "@/lib/units";
import { Tilt } from "@/components/motion-primitives/tilt";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/utils";

import { Confirm, InviteLink } from "./invite";
import { outingFacts } from "./outing";
import { CARD, celebrate, Faces, HEAD } from "./parts/bits";
import { Patch } from "./parts/patch";

const FIRST = 4;

/** Hikes the club did together. Quiet for members until there is one. */
export function Outings({ club, slug, period, leads }: { club: string; slug: string; period: Period; leads: boolean }) {
  const units = useUnits();
  const load = useLoad(`${club}:${period}`, () => outings(club, period));
  const [all, setAll] = useState(false);
  const data = load.data;
  if (load.error && !data)
    return (
      <div className="mt-14">
        <Notice action={<Button look="plain" onClick={load.reload}>Try again</Button>} tone="bad">
          The club’s hikes didn’t load. {load.error}
        </Notice>
      </div>
    );
  if (!data || (!data.outings && !leads)) return null;
  const list = data.list.slice(0, all ? undefined : FIRST);
  return (
    <section className="mt-16 sm:mt-24">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className={HEAD}>Hikes together</h2>
          {data.outings > 0 && (
            <p className="mt-2.5 max-w-[58ch] text-[16px] text-muted-ink leading-relaxed">
              {plural(data.outings, "club hike")}, joined {plural(data.times, "time")}
              {data.km > 0 && `. ${distance(data.km, units)} of trail, counting each hike once`}.
              {data.list.some((o) => o.open && !o.there) && " If you share your name, members see it as soon as you say you were there."}
            </p>
          )}
        </div>
        {leads && (
          <Link className={buttonClass("plain")} href={`/clubs/${slug}/add-hike`}>
            Add a club hike
          </Link>
        )}
      </div>
      {data.outings === 0 ? (
        <p className={cn(CARD, "mt-7 p-6 text-muted-ink")}>
          {period === "all" ? "Been out together? Add the hike and send one link. Everyone who came taps “I was there”, no recording needed." : "No club hikes in this stretch of time."}
        </p>
      ) : (
        <ul aria-busy={load.stale} className={cn("mt-7 grid items-start gap-4 transition-opacity sm:grid-cols-2", list.length > 2 && "lg:grid-cols-4", load.stale && "opacity-50")}>
          {list.map((o) => (
            <Row key={o.id} o={o} reload={load.reload} wide={list.length < 3} />
          ))}
        </ul>
      )}
      {data.list.length > FIRST && !all && (
        <Button className="mt-4" look="plain" onClick={() => setAll(true)}>
          Show {data.outings > data.list.length ? `the latest ${data.list.length}` : `all ${data.list.length}`}
        </Button>
      )}
    </section>
  );
}

function Row({ o, reload, wide }: { o: OutingRow; reload: () => void; wide: boolean }) {
  const units = useUnits();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(what: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await what();
      reload();
    } catch (e) {
      setError(plain(e));
    }
    setBusy(false);
  }
  const names = whoCame(o.names.map((n) => n.display_name), o.came);
  return (
    <li className={cn(CARD, "flex flex-col p-5", wide && "lg:grid lg:grid-cols-[176px_1fr] lg:gap-x-7 lg:p-6")}>
      <Tilt className={cn("mx-auto w-full max-w-44", wide && "lg:row-span-2 lg:self-center")} rotationFactor={14} springOptions={{ stiffness: 220, damping: 20 }}>
        <Patch className="w-full drop-shadow-[0_10px_14px_rgb(28_33_30/0.22)]" line={shortDate(o.hiked_on).split(",")[0]!.toUpperCase()} seed={o.id} />
      </Tilt>
      <div className={cn("mt-5 flex-1", wide && "lg:mt-0")}>
        <h3 className="break-words font-display font-bold text-[1.22rem] leading-tight tracking-[-0.02em]">{o.title}</h3>
        <p className="mt-1.5 text-[14.5px] text-muted-ink leading-snug">{[shortDate(o.hiked_on), outingFacts(o, units)].filter(Boolean).join(", ")}</p>
        <div className="mt-4 flex items-center gap-3">
          <Faces more={o.came > 4 ? o.came - Math.min(4, o.names.length) : 0} people={o.names.slice(0, 4).map((n) => ({ name: n.display_name, path: n.avatar_path }))} />
          <p className="text-[14.5px] leading-snug">
            {o.came === 0 ? "Nobody has confirmed yet" : `${count(o.came)} came`}
            {!o.open && <span className="text-muted-ink">, closed</span>}
          </p>
        </div>
        {names && <p className="sr-only">{names}</p>}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {o.there ? (
          <span className="text-[14.5px]">
            <span className="font-semibold text-streak">You were there.</span>{" "}
            <button aria-label={`Undo: I wasn’t on ${o.title}`} className="min-h-11 px-1 underline underline-offset-4 disabled:opacity-50" disabled={busy} onClick={() => run(() => confirmOuting(o.id, false))} type="button">
              Undo
            </button>
          </span>
        ) : (
          o.open && (
            <Button
              aria-label={`I was on ${o.title}`}
              busy={busy}
              onClick={(e) => {
                const from = e.currentTarget;
                void run(async () => {
                  await confirmOuting(o.id, true);
                  void celebrate(from);
                });
              }}
            >
              I was there
            </Button>
          )
        )}
        {o.code && (
          <Button aria-expanded={open} aria-label={`${o.open ? "Link and options" : "Options"} for ${o.title}`} look="plain" onClick={() => setOpen(!open)}>
            {o.open ? "Link" : "Options"}
          </Button>
        )}
      </div>
      {error && (
        <div className="mt-3 lg:col-span-full">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}
      {o.code && open && (
        <div className="mt-4 space-y-4 lg:col-span-full rounded-xl bg-raised/60 p-4">
          {o.open ? (
            <>
              <p className="text-[15px] leading-relaxed">Send this to the people who came. It also lets them join the club, so keep it to your group.</p>
              <InviteLink club={o.title} code={o.code} kind="outing" />
            </>
          ) : (
            <p className="text-[15px] leading-relaxed">The link is off, so nobody else can say they were there.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button busy={busy} look="plain" onClick={() => run(() => rpc("set_outing_open", { p_outing: o.id, p_open: !o.open }))}>
              {o.open ? "Close it" : "Open it for 30 days"}
            </Button>
            <Confirm ask="It leaves the club’s totals and the history of everyone who confirmed it. Hikes people recorded themselves stay." onYes={() => run(() => rpc("delete_club_outing", { p_outing: o.id }))} yes="Delete it">
              Delete this hike
            </Confirm>
          </div>
        </div>
      )}
    </li>
  );
}

const count = (n: number) => n.toLocaleString("en-US");
