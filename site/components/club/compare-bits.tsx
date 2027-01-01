"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";

import { Area, Button, Check, Confirm, Field, Notice } from "@/components/account/ui";
import { CARD, buttonClass } from "@/lib/look";
import { effort, PACES, SHAPES, TERRAIN, type ClubRef, type Route, type Shortlist } from "@/lib/club";
import { climb, length, plural, useUnits } from "@/lib/units";
import { useDo } from "@/lib/useDo";
import { shortlistText, tellAgain } from "@/lib/words";

import { CopyText, EffortMark } from "./facts";
import { Day } from "./home-bits";

/** The same facts in the same order for each route. Stacked on a phone, in columns when there's room. */
export function SideBySide({ club, routes, leads }: { club: ClubRef; routes: Route[]; leads: boolean }) {
  const u = useUnits();
  const rows: [string, (r: Route) => ReactNode][] = [
    ["Distance", (r) => length(r.distance_m, u)],
    ["Climb", (r) => (r.gain_m === null ? "Not known" : climb(r.gain_m, u))],
    [
      "Estimated effort",
      (r) => (
        <span className="inline-flex items-center gap-2">
          <EffortMark level={r.level} />
          {effort(r.level)}
        </span>
      ),
    ],
    ["Pace", (r) => (r.pace ? PACES[r.pace] : "Not set")],
    ["Shape", (r) => SHAPES[r.shape]],
    ["Terrain", (r) => (r.terrain.length ? r.terrain.map((t) => TERRAIN[t]).join(", ") : "Not set")],
    ["Warning", (r) => r.warnings || "None written"],
    [
      "Last led",
      (r) =>
        r.last_led ? (
          <>
            <Day day={r.last_led} />
            {r.led > 1 && `, ${plural(r.led, "time")} in all`}
          </>
        ) : (
          "Not yet"
        ),
    ],
    ["Would repeat", (r) => tellAgain(r.again) ?? "Fewer than five answers"],
    [
      "Leader saw",
      (r) =>
        r.seen ? (
          <>
            {r.seen.body} (<Day day={r.seen.seen_on} />)
          </>
        ) : (
          "No notes"
        ),
    ],
  ];
  const columns = { 1: "", 2: "md:grid-cols-2", 3: "md:grid-cols-3" }[Math.min(routes.length, 3)];
  return (
    <ul className={`grid gap-4 ${columns}`}>
      {routes.map((r) => (
        <li className={`${CARD} flex flex-col p-5`} key={r.id}>
          <h2 className="break-words font-display font-bold text-[1.35rem] leading-tight tracking-[-0.02em]">
            <Link className="underline-offset-4 hover:underline" href={`/clubs/${club.slug}/routes/${r.id}`}>
              {r.name}
            </Link>
          </h2>
          <p className="text-[15px] text-muted-ink">{r.area || "No area given"}</p>
          <dl className="mt-3 divide-y divide-line border-line border-t">
            {rows.map(([name, show]) => (
              <div className="flex justify-between gap-5 py-2.5 text-[15px] md:block lg:flex" key={name}>
                <dt className="shrink-0 text-muted-ink">{name}</dt>
                <dd className="min-w-0 break-words text-right font-medium md:text-left lg:text-right">{show(r)}</dd>
              </div>
            ))}
          </dl>
          {leads && r.status === "shared" && (
            <div className="mt-auto pt-4">
              <Link className={buttonClass("plain", "w-full")} href={`/clubs/${club.slug}/outings/new?route=${r.id}`}>
                Plan this one
              </Link>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function Words({ title, note, shared, set }: { title: string; note: string; shared: boolean; set: (x: { title?: string; note?: string; shared?: boolean }) => void }) {
  return (
    <>
      <Field hint="“Wednesday options”, say." id="list-title" label="Name" maxLength={80} onChange={(e) => set({ title: e.target.value })} value={title} />
      <Area id="list-note" label="Note (optional)" maxLength={400} onChange={(e) => set({ note: e.target.value })} rows={2} value={note} />
      <Check checked={shared} onChange={(on) => set({ shared: on })}>
        Let every member see it. Otherwise only leaders can. Nobody outside the club ever does.
      </Check>
    </>
  );
}

export function SaveShortlist({ club, routes }: { club: ClubRef; routes: string[] }) {
  const { run, busy, error } = useDo();
  const router = useRouter();
  const [w, setW] = useState({ title: "", note: "", shared: false });
  return (
    <form
      className="mt-10 max-w-xl space-y-5 border-line border-t pt-8"
      onSubmit={async (e: FormEvent) => {
        e.preventDefault();
        const got = await run<string>("save_shortlist", { p_club: club.id, p_title: w.title, p_note: w.note, p_routes: routes, p_shared: w.shared, p_list: null });
        if (got.ok) router.push(`/clubs/${club.slug}/shortlists/${got.data}`);
      }}
    >
      <h2 className="font-display font-bold text-[1.5rem] tracking-[-0.025em]">Keep these as a shortlist</h2>
      <Words {...w} set={(x) => setW({ ...w, ...x })} />
      {error && <Notice tone="bad">{error}</Notice>}
      <Button busy={!!busy} disabled={w.title.trim().length < 2} type="submit">
        Save the shortlist
      </Button>
    </form>
  );
}

export function ShareShortlist({ list: s }: { list: Shortlist }) {
  const u = useUnits();
  const [link] = useState(() => (typeof window === "undefined" ? "" : `${window.location.origin}/clubs/${s.club.slug}/shortlists/${s.id}`));
  return <CopyText hint={`Paste it wherever your club talks. Apex doesn’t send it. ${s.shared ? "The link only opens for members." : "Right now the link only opens for leaders."}`} id="list-text" text={shortlistText(s.title, s.note, s.routes, u, link)} />;
}

export function ShortlistTools({ list: s }: { list: Shortlist }) {
  const { run, busy, error } = useDo();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [w, setW] = useState({ title: s.title, note: s.note, shared: s.shared });
  // Retired routes can stay on an old list, but can't be saved onto one again.
  const keep = s.routes.filter((r) => r.status === "shared").map((r) => r.id);
  if (open)
    return (
      <form
        className="w-full max-w-xl space-y-5"
        onSubmit={async (e: FormEvent) => {
          e.preventDefault();
          if ((await run("save_shortlist", { p_club: s.club.id, p_title: w.title, p_note: w.note, p_routes: keep, p_shared: w.shared, p_list: s.id })).ok) setOpen(false);
        }}
      >
        <Words {...w} set={(x) => setW({ ...w, ...x })} />
        {keep.length < s.routes.length && <p className="text-[15px] text-muted-ink">Retired routes come off the list when you save.</p>}
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex gap-3">
          <Button busy={!!busy} disabled={w.title.trim().length < 2} type="submit">
            Save
          </Button>
          <Button look="plain" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </div>
      </form>
    );
  return (
    <>
      <Button look="plain" onClick={() => setOpen(true)}>
        Change it
      </Button>
      <Confirm
        ask="The routes stay in the library."
        onYes={async () => {
          if ((await run("delete_shortlist", { p_list: s.id })).ok) router.replace(`/clubs/${s.club.slug}`);
        }}
        yes="Delete the shortlist"
      >
        Delete it
      </Confirm>
      {error && <p className="basis-full text-[15px] text-d5">{error}</p>}
    </>
  );
}
