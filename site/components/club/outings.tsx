"use client";

import Link from "next/link";
import { useState } from "react";

import { Button, buttonClass, Notice } from "@/components/account/ui";
import type { Period } from "@/lib/clubs";
import { confirmOuting, outings, whoCame, type OutingRow } from "@/lib/outings";
import { plain, rpc } from "@/lib/supabase";
import { distance, plural, shortDate, useUnits } from "@/lib/units";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/utils";

import { Confirm, InviteLink } from "./invite";
import { outingFacts } from "./outing";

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
    <section className="mt-14">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="font-display font-bold text-[1.7rem] leading-tight tracking-[-0.025em]">Hikes together</h2>
          {data.outings > 0 && (
            <p className="mt-1 max-w-[58ch] text-[15px] text-muted-ink leading-relaxed">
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
        <p className="mt-5 max-w-none border-line border-y py-6 text-muted-ink">
          {period === "all" ? "Been out together? Add the hike and send one link. Everyone who came taps “I was there”, no recording needed." : "No club hikes in this stretch of time."}
        </p>
      ) : (
        <ul aria-busy={load.stale} className={cn("mt-5 border-line border-t transition-opacity", load.stale && "opacity-50")}>
          {list.map((o) => (
            <Row key={o.id} o={o} reload={load.reload} />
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

function Row({ o, reload }: { o: OutingRow; reload: () => void }) {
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
    <li className="border-line border-b py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h3 className="break-words font-semibold text-[17px] leading-snug">{o.title}</h3>
          <p className="mt-0.5 text-[15px] text-muted-ink leading-snug">{[shortDate(o.hiked_on), outingFacts(o, units)].filter(Boolean).join(", ")}</p>
          <p className="mt-1 break-words text-[15px] leading-snug">
            {!o.open && "Closed. "}
            {o.came === 0 ? "Nobody has confirmed yet" : `${count(o.came)} came`}
            {names && <span className="text-muted-ink">: {names}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {o.there ? (
            <span className="text-[15px]">
              You were there.{" "}
              <button aria-label={`Undo: I wasn’t on ${o.title}`} className="min-h-11 px-1 underline underline-offset-4 disabled:opacity-50" disabled={busy} onClick={() => run(() => confirmOuting(o.id, false))} type="button">
                Undo
              </button>
            </span>
          ) : (
            o.open && (
              <Button aria-label={`I was on ${o.title}`} busy={busy} onClick={() => run(() => confirmOuting(o.id, true))}>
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
      </div>
      {error && (
        <div className="mt-3">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}
      {o.code && open && (
        <div className="mt-4 max-w-2xl space-y-4 bg-raised/60 p-4 sm:p-5">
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
