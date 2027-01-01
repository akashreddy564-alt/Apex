"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Area, Button, Field, inputClass, Notice, Tabs } from "@/components/account/ui";
import { PickOne } from "@/components/import/pick-one";
import { buttonClass } from "@/lib/look";
import { take } from "@/lib/carry";
import type { ClubRef, Outing, Pace, Route } from "@/lib/club";
import { dayName, useUnits } from "@/lib/units";
import { useDo } from "@/lib/useDo";
import { cn } from "@/lib/utils";
import { factsLine } from "@/lib/words";

import { Numbers } from "./facts";
import { emptyRoute, PaceAsk, readRoute, RouteFields, type RouteDraft } from "./route-fields";
import { fromFile } from "./route-form";

/** What a past outing can lend a new one: its title, route and pace. Nothing else about that day. */
export interface Again {
  title: string;
  pace: Pace | null;
}

export function OutingForm({ club, today, routes, outing, start, again }: { club: ClubRef; today: string; routes: Route[]; outing?: Outing; start?: string; again?: Again }) {
  const u = useUnits();
  const router = useRouter();
  const { run, busy, error, setError } = useDo();
  const [how, setHow] = useState<"library" | "typed">(routes.length || outing ? "library" : "typed");
  const [routeId, setRouteId] = useState<string | null>(outing?.route_id ?? start ?? null);
  const [draft, setDraft] = useState<RouteDraft>(emptyRoute);
  const [title, setTitle] = useState(outing?.title ?? again?.title ?? "");
  const [day, setDay] = useState(outing?.hike_on ?? "");
  const chosen = routes.find((r) => r.id === routeId);
  const [pace, setPace] = useState<Pace | null>(outing?.pace ?? again?.pace ?? chosen?.pace ?? null);
  const [note, setNote] = useState(outing?.note ?? "");
  const [link, setLink] = useState(outing?.signup_url ?? "");
  const [warnings, setWarnings] = useState(outing?.warnings ?? chosen?.warnings ?? "");
  const [wrong, setWrong] = useState<{ day?: string; route?: string; link?: string; typed?: Record<string, string> }>({});
  const form = useRef<HTMLFormElement>(null);
  const past = !!day && day <= today;

  useEffect(() => {
    const c = outing ? null : take();
    if (!c) return;
    /* eslint-disable react-hooks/set-state-in-effect -- it can only be taken once the page is running */
    setHow("typed");
    setDraft((was) => ({ ...was, ...fromFile(c, u) }));
    if (c.day) setDay(c.day);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [outing, u]);

  const choose = (r: Route) => {
    setRouteId(r.id);
    setPace(r.pace);
    setWarnings(r.warnings);
  };

  async function save(then: "keep" | "publish" | "close") {
    const typed = how === "typed" ? readRoute(draft, u) : null;
    const next = {
      ...(!day && { day: "Pick the day." }),
      ...(how === "library" && !routeId && { route: "Pick a route." }),
      ...(typed && !typed.ok && { typed: typed.wrong as Record<string, string> }),
      ...(link.trim() && !/^https:\/\/[^\s]+\.[^\s]+/i.test(link.trim()) && { link: "Use the full address, starting with https://" }),
    };
    setWrong(next);
    if (Object.keys(next).length) {
      setError("Something above still needs filling in.");
      return requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
    }
    const saved = await run<{ id: string; version: number }>(
      "save_club_hike",
      {
        p_club: club.id,
        p: { title, hike_on: day, pace, note, signup_url: link, warnings, ...(typed?.ok ? { route: { ...typed.p, pace, warnings } } : { route_id: routeId }) },
        p_hike: outing?.id ?? null,
        p_version: outing?.version ?? null,
      },
      then,
    );
    if (!saved.ok) return;
    const { id, version } = saved.data;
    if (then === "publish") await run("publish_club_hike", { p_hike: id, p_version: version }, then);
    if (then === "close") await run("close_club_hike", { p_hike: id, p_version: version, p: { as_planned: true } }, then);
    // If that last step failed it's safe as a draft, and its own page says so.
    router.push(`/clubs/${club.slug}/outings/${id}`);
  }

  const first = outing?.status === "published" ? "keep" : past ? "close" : "publish";
  return (
    <form
      className="max-w-3xl space-y-9"
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void save(first);
      }}
      ref={form}
    >
      <section aria-labelledby="which">
        <h2 className="mb-4 font-display font-bold text-[1.4rem] tracking-[-0.02em]" id="which">
          Which route?
        </h2>
        {routes.length > 0 && <Tabs label="Where the route comes from" onChange={setHow} options={[{ id: "library", label: "From the library" }, { id: "typed", label: "A new one" }]} value={how} />}
        <div className="mt-5">
          {how === "library" ? (
            <RoutePicker chosen={chosen} kept={outing && !chosen ? outing : undefined} onPick={choose} routes={routes} wrong={wrong.route} />
          ) : (
            <div className="space-y-7">
              <PickOne
                onPick={(c) => {
                  setDraft({ ...draft, ...fromFile(c, u) });
                  if (c.day && !day) setDay(c.day);
                }}
              />
              <RouteFields id="new" onChange={setDraft} pace={false} value={draft} warnings={false} wrong={wrong.typed ?? {}} />
            </div>
          )}
        </div>
      </section>
      <section aria-labelledby="when" className="space-y-6 border-line border-t pt-8">
        <h2 className="font-display font-bold text-[1.4rem] tracking-[-0.02em]" id="when">
          The outing
        </h2>
        <div className="grid gap-6 sm:grid-cols-[14rem_1fr]">
          <Field error={wrong.day} hint={past ? "This one has happened." : undefined} id="day" label="Day" min="1980-01-01" onChange={(e) => setDay(e.target.value)} type="date" value={day} />
          <Field hint="Left empty, it takes the route’s name." id="title" label="Title (optional)" maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Wednesday social" value={title} />
        </div>
        <PaceAsk onChange={setPace} value={pace} />
        <Area hint="Shown to every member." id="warning" label="Warning (optional)" maxLength={400} onChange={(e) => setWarnings(e.target.value)} rows={2} value={warnings} />
        <Area hint="Every member can read this, and it’s dated today. Leave out home addresses, phone numbers and anything private." id="note" label="Note to members (optional)" maxLength={600} onChange={(e) => setNote(e.target.value)} value={note} />
        <Field autoCapitalize="none" error={wrong.link} hint="Your club’s own page. Apex shows where it goes and never signs anyone up." id="link" inputMode="url" label="Official signup link (optional)" maxLength={500} onChange={(e) => setLink(e.target.value)} placeholder="https://" spellCheck={false} type="url" value={link} />
      </section>
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button busy={busy === first} disabled={!!busy} type="submit">
          {first === "keep" ? "Save changes" : first === "close" ? "Record as done" : "Post to members"}
        </Button>
        {outing?.status !== "published" && (
          <Button busy={busy === "keep"} disabled={!!busy} look="plain" onClick={() => void save("keep")}>
            Save as a draft
          </Button>
        )}
        <Link className={buttonClass("plain", "border-transparent")} href={outing ? `/clubs/${club.slug}/outings/${outing.id}` : `/clubs/${club.slug}/outings`}>
          Cancel
        </Link>
      </div>
      {first === "close" && <p className="max-w-[60ch] text-[15px] text-muted-ink">It counts as one club outing at {chosen ? factsLine(chosen, u).split(",")[0] : "the distance above"}, and members can say they were there. You can correct it later.</p>}
    </form>
  );
}

function RoutePicker({ routes, chosen, kept, onPick, wrong }: { routes: Route[]; chosen?: Route; kept?: Outing; onPick: (r: Route) => void; wrong?: string }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(!chosen && !kept);
  const words = q.trim().toLowerCase();
  const fits = routes.filter((r) => !words || `${r.name} ${r.area}`.toLowerCase().includes(words));
  if (!open && (chosen || kept))
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-4 ring-2 ring-forest sm:p-5">
        <div className="min-w-0">
          <p className="break-words font-semibold text-[17px]">{chosen?.name ?? kept!.route_name}</p>
          <p className="text-[15px] text-muted-ink">{chosen?.area ?? kept!.area}</p>
          <Numbers className="mt-1.5" of={chosen ?? kept!} pace={false} />
        </div>
        <Button look="plain" onClick={() => setOpen(true)}>
          Pick another
        </Button>
      </div>
    );
  return (
    <div>
      <label className="sr-only" htmlFor="route-find">
        Find a route
      </label>
      <input aria-describedby={wrong ? "route-wrong" : undefined} aria-invalid={!!wrong || undefined} className={cn(inputClass, "max-w-xl")} id="route-find" maxLength={60} onChange={(e) => setQ(e.target.value)} placeholder="Type a route or place" type="search" value={q} />
      {wrong && (
        <p className="mt-2 font-medium text-[14px] text-d5" id="route-wrong">
          {wrong}
        </p>
      )}
      <ul className="mt-3 max-h-80 divide-y divide-line overflow-y-auto rounded-2xl bg-white ring-1 ring-line">
        {fits.map((r) => (
          <li key={r.id}>
            <button
              className="block w-full px-4 py-3 text-left hover:bg-raised/50"
              onClick={() => {
                onPick(r);
                setOpen(false);
              }}
              type="button"
            >
              <span className="block break-words font-semibold text-[16px]">
                {r.name}
                {r.area && <span className="font-normal text-muted-ink">, {r.area}</span>}
              </span>
              <Numbers className="mt-1 text-[14.5px]" of={r} />
            </button>
          </li>
        ))}
        {fits.length === 0 && <li className="px-4 py-4 text-[15px] text-muted-ink">No route by that name.</li>}
      </ul>
    </div>
  );
}

export const DayText = ({ day }: { day: string }) => <>{dayName(day)}</>;
