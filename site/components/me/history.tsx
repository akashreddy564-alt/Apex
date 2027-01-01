"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Button, Confirm, Field, Notice } from "@/components/account/ui";
import { CatalogSearch } from "@/components/club/catalog-search";
import { WantsForm } from "@/components/club/wants-form";
import type { MyAnswer, Search, Wants } from "@/lib/club";
import { climb, length, shortDate, useUnits } from "@/lib/units";
import { askFor, useDo } from "@/lib/useDo";
import { wantsLine } from "@/lib/words";

export interface HistoryRow {
  id: string;
  source: "recorded" | "logged" | "import" | "club";
  provider: string | null;
  title: string;
  hiked_on: string | null;
  distance_m: number | null;
  gain_m: number | null;
  trail_id: string | null;
  ranked: boolean;
}
const FROM: Record<string, string> = { alltrails: "AllTrails", garmin: "Garmin", gaia: "Gaia GPS", hiiker: "HiiKER", strava: "Strava", apple: "Apple Health", other: "a file" };
/** Where each hike came from, said plainly: a club outing is only ever what someone answered. */
const source = (h: HistoryRow) => (h.source === "recorded" ? "Recorded in Apex" : h.source === "logged" ? "Logged in Apex" : h.source === "club" ? `You said you went, with ${h.provider}` : `Imported from ${FROM[h.provider ?? "other"]}`);

function useMore<T>(name: "my_history" | "my_answers", first: T[], page: number) {
  const [rows, setRows] = useState(first);
  const [seen, setSeen] = useState(first);
  const [busy, setBusy] = useState(false);
  const [end, setEnd] = useState(first.length < page);
  const [error, setError] = useState<string | null>(null);
  // The page was drawn again after a change: start over from what it has now.
  if (seen !== first) {
    setSeen(first);
    setRows(first);
    setEnd(first.length < page);
  }
  async function more() {
    setBusy(true);
    const got = await askFor<T[]>(name, name === "my_history" ? { p_limit: page, p_offset: rows.length } : { p_offset: rows.length });
    setBusy(false);
    setError(got.ok ? null : got.message);
    if (!got.ok) return;
    setRows([...rows, ...got.data]);
    setEnd(got.data.length < page);
  }
  return { rows, busy, end, error, more };
}

export function History({ first }: { first: HistoryRow[] }) {
  const u = useUnits();
  const { rows, busy, end, error, more } = useMore("my_history", first, 50);
  const [open, setOpen] = useState<string | null>(null);
  const { run, error: wrong } = useDo();
  const imports = rows.filter((r) => r.source === "import").length;
  if (!rows.length) return <p className="mt-4 max-w-[56ch] text-[16.5px] text-muted-ink leading-relaxed">Hikes you log in the app, import here, or say you went on with a club all show up in this list. Only you see it.</p>;
  return (
    <>
      <p className="mt-3 max-w-[60ch] text-[15.5px] text-muted-ink leading-relaxed">Only you see this list. Each hike shows once.</p>
      <ul className="mt-4 divide-y divide-line border-line border-y">
        {rows.map((h) => (
          <li className="py-4" key={h.source + h.id}>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="break-words font-semibold text-[16.5px] leading-snug">{h.title}</p>
                <p className="mt-0.5 text-[15px]" suppressHydrationWarning>
                  {[h.hiked_on ? shortDate(h.hiked_on) : "No date", h.distance_m !== null && length(h.distance_m, u), h.gain_m !== null && `↑ ${climb(h.gain_m, u)}`].filter(Boolean).join(", ")}
                </p>
                <p className="text-[14.5px] text-muted-ink">{source(h)}</p>
              </div>
              {h.source === "import" && (
                <Button aria-expanded={open === h.id} look="plain" onClick={() => setOpen(open === h.id ? null : h.id)}>
                  {open === h.id ? "Close" : "Edit"}
                  <span className="sr-only"> {h.title}</span>
                </Button>
              )}
            </div>
            {open === h.id && <EditImport done={() => setOpen(null)} h={h} />}
          </li>
        ))}
      </ul>
      {(error ?? wrong) && (
        <div className="mt-4">
          <Notice tone="bad">{error ?? wrong}</Notice>
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        {!end && (
          <Button busy={busy} look="plain" onClick={() => void more()}>
            Show more
          </Button>
        )}
        {imports > 0 && (
          <Confirm ask="Every hike and plan you imported is deleted from Apex. Hikes you logged or ranked in the app stay. You’d need the files to bring them back." onYes={async () => void (await run("delete_imports", { p_import: null }))} yes="Delete them all">
            Delete all imports
          </Confirm>
        )}
      </div>
    </>
  );
}

function EditImport({ h, done }: { h: Pick<HistoryRow, "id" | "title" | "hiked_on" | "trail_id">; done: () => void }) {
  const { run, busy, error } = useDo();
  const [title, setTitle] = useState(h.title);
  const [day, setDay] = useState(h.hiked_on ?? "");
  const [trail, setTrail] = useState<{ id: string; name: string } | null>(null);
  return (
    <form
      className="mt-4 space-y-5 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5"
      onSubmit={async (e: FormEvent) => {
        e.preventDefault();
        if ((await run("change_import", { p_import: h.id, p: { title, hiked_on: day || null, ...(trail && { trail_id: trail.id }) } })).ok) done();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <Field id={`t-${h.id}`} label="Name" maxLength={80} onChange={(e) => setTitle(e.target.value)} value={title} />
        <Field id={`d-${h.id}`} label="Day" onChange={(e) => setDay(e.target.value)} type="date" value={day} />
      </div>
      {trail ? (
        <p className="text-[15px]">
          Trail: <strong className="font-semibold">{trail.name}</strong>{" "}
          <button className="min-h-11 px-1 underline underline-offset-4" onClick={() => setTrail(null)} type="button">
            Undo
          </button>
        </p>
      ) : (
        <CatalogSearch hint="So you can rank it in the app. Apex never picks one for you." id={`trail-${h.id}`} label={h.trail_id ? "It’s linked to a trail. Pick another?" : "Which trail was it? (optional)"} onPick={setTrail} />
      )}
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button busy={busy === "change_import"} disabled={!!busy} type="submit">
          Save
        </Button>
        <Confirm ask="It’s deleted from Apex. You’d need the file to bring it back." onYes={async () => void (await run("delete_imports", { p_import: h.id }))} yes="Delete it">
          Delete
        </Confirm>
      </div>
    </form>
  );
}

export function Plans({ plans }: { plans: { id: string; title: string; distance_m: number; gain_m: number | null }[] }) {
  const u = useUnits();
  const { run, busy, error } = useDo();
  return (
    <section aria-labelledby="plans">
      <h2 className="font-display font-bold text-[1.6rem] tracking-[-0.025em]" id="plans">
        Planned routes
      </h2>
      <p className="mt-1 text-[15.5px] text-muted-ink">Routes from your files that you haven’t said you walked. They don’t count as hikes.</p>
      {error && <p className="mt-2 text-[15px] text-d5">{error}</p>}
      <ul className="mt-3 divide-y divide-line border-line border-y">
        {plans.map((p) => (
          <li className="flex items-center justify-between gap-4 py-3.5" key={p.id}>
            <div className="min-w-0">
              <p className="break-words font-semibold text-[16px]">{p.title}</p>
              <p className="text-[15px]">
                {length(p.distance_m, u)}
                {p.gain_m !== null && `, ↑ ${climb(p.gain_m, u)}`}
              </p>
            </div>
            <Button busy={busy === p.id} disabled={!!busy} look="plain" onClick={() => void run("delete_imports", { p_import: p.id }, p.id)}>
              Delete
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export interface OldAnswer extends Pick<MyAnswer, "attended" | "partial_m" | "again" | "felt"> {
  hike_id: string;
  hike_on: string;
  title: string | null;
  club: string | null;
  slug: string | null;
}
export function MyAnswers({ first }: { first: OldAnswer[] }) {
  const { rows, busy, end, error, more } = useMore("my_answers", first, 50);
  const { run, busy: doing, error: wrong } = useDo();
  if (!rows.length) return null;
  return (
    <section aria-labelledby="answers">
      <h2 className="font-display font-bold text-[1.6rem] tracking-[-0.025em]" id="answers">
        What you told clubs
      </h2>
      <ul className="mt-3 divide-y divide-line border-line border-y">
        {rows.map((a) => (
          <li className="flex items-center justify-between gap-4 py-3.5" key={a.hike_id}>
            <div className="min-w-0">
              {a.slug ? (
                <Link className="break-words font-semibold text-[16px] underline-offset-4 hover:underline" href={`/clubs/${a.slug}/outings/${a.hike_id}#answer`}>
                  {a.title}
                </Link>
              ) : (
                <p className="font-semibold text-[16px]">An outing with a club you left</p>
              )}
              <p className="text-[14.5px] text-muted-ink" suppressHydrationWarning>
                {[shortDate(a.hike_on), { full: "did it all", partial: "did part", skipped: "didn’t go" }[a.attended], a.again && `again: ${a.again}`].filter(Boolean).join(", ")}
              </p>
            </div>
            {!a.slug && (
              <Button busy={doing === a.hike_id} disabled={!!doing} look="plain" onClick={() => void run("withdraw_answer", { p_hike: a.hike_id }, a.hike_id)}>
                Delete
              </Button>
            )}
          </li>
        ))}
      </ul>
      {(error ?? wrong) && <p className="mt-3 text-[15px] text-d5">{error ?? wrong}</p>}
      {!end && (
        <Button busy={busy} className="mt-4" look="plain" onClick={() => void more()}>
          Show more
        </Button>
      )}
    </section>
  );
}

export function Usual({ wants: was, searches }: { wants: Wants; searches: Search[] }) {
  const u = useUnits();
  const { run, busy, error } = useDo();
  const [open, setOpen] = useState(false);
  const [wants, setWants] = useState(was);
  const none = !Object.keys(was).length;
  return (
    <section aria-labelledby="usual">
      <h2 className="font-display font-bold text-[1.6rem] tracking-[-0.025em]" id="usual">
        Your usual hike
      </h2>
      <p className="mt-1 text-[16px]">{none ? "Not set. Set it once and it’s one tap in any club’s library." : wantsLine(was, u)}</p>
      {open ? (
        <div className="mt-5">
          <WantsForm name="usual" onChange={setWants} value={wants} />
          <div className="mt-6 flex gap-3">
            <Button busy={!!busy} onClick={async () => (await run("save_hike_preferences", { p_wants: wants })).ok && setOpen(false)}>
              Save
            </Button>
            <Button
              look="plain"
              onClick={() => {
                setWants(was);
                setOpen(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button className="mt-3" look="plain" onClick={() => setOpen(true)}>
          {none ? "Set it" : "Change it"}
        </Button>
      )}
      {error && <p className="mt-3 text-[15px] text-d5">{error}</p>}
      {searches.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-line border-y">
          {searches.map((s) => (
            <li className="flex items-center justify-between gap-4 py-3" key={s.id}>
              <div className="min-w-0">
                <p className="break-words font-semibold text-[15.5px]">{s.name}</p>
                <p className="text-[14.5px] text-muted-ink">{wantsLine(s.wants, u)}</p>
              </div>
              <Button busy={busy === s.id} disabled={!!busy} look="plain" onClick={() => void run("delete_hike_search", { p_search: s.id }, s.id)}>
                Delete
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
