"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button, Choice, Confirm, Field, inputClass, Notice } from "@/components/account/ui";
import type { Outing, OutingPage, Route } from "@/lib/club";
import { climb, climbText, climbUnit, count, length, lengthText, plural, shortDate, typedClimb, typedLength, useUnits } from "@/lib/units";
import { useDo } from "@/lib/useDo";
import { outingText, offDescription, tellFelt } from "@/lib/words";

import { CopyText } from "./facts";

/** Says how the walk differed from the plan, and if a leader corrected it since. */
export function Variation({ done: d, planned }: { done: NonNullable<Outing["done"]>; planned: Outing }) {
  const u = useUnits();
  return (
    <>
      {!d.as_planned && (
        <p className="mt-3 max-w-[60ch] text-[15.5px] leading-relaxed">
          Planned as {planned.route_name}, {length(planned.distance_m, u)}. {d.variation}
        </p>
      )}
      {d.corrected_at && (
        <p className="mt-3 max-w-[60ch] rounded-2xl bg-raised/70 px-4 py-3 text-[15px] leading-relaxed">
          Corrected <span suppressHydrationWarning>{shortDate(d.corrected_at)}</span>: {d.correction}
        </p>
      )}
    </>
  );
}

export function Took({ of: o }: { of: OutingPage }) {
  const u = useUnits();
  const t = o.took;
  const felt = tellFelt(o.felt);
  return (
    <section aria-labelledby="took">
      <h2 className="mb-2 font-display font-bold text-[1.5rem] tracking-[-0.025em]" id="took">
        How it went
      </h2>
      <p className="text-[16px]">
        {length(o.done!.distance_m, u)} on the day{o.done!.gain_m != null && `, ${climb(o.done!.gain_m, u)} of climb`}.
      </p>
      {t ? (
        <>
          <p className="mt-1.5 text-[16px]">
            {plural(t.people, "member")} said they went
            {t.full !== undefined && t.part !== undefined && `: ${count(t.full)} did it all, ${count(t.part)} did part`}.{t.participant_m !== undefined && ` Together, ${length(t.participant_m, u)} reported.`}
          </p>
          {felt && <p className="mt-1.5 text-[16px]">{felt}.</p>}
          {o.leads && offDescription(o.felt) && (
            <p className="mt-3 max-w-[60ch] rounded-2xl bg-raised/70 px-4 py-3 text-[15px] leading-relaxed">
              {offDescription(o.felt)}{" "}
              <Link className="font-semibold underline underline-offset-4" href={`/clubs/${o.club.slug}/routes/${o.done!.route?.id ?? o.route_id}/edit`}>
                Review the route
              </Link>
            </p>
          )}
        </>
      ) : (
        <p className="mt-1.5 max-w-[56ch] text-[15.5px] text-muted-ink leading-relaxed">Totals show here once at least five members have answered. They’re added up once a week.</p>
      )}
      {t && <p className="mt-2 text-[14.5px] text-muted-ink">What members reported, not an attendance record.</p>}
    </section>
  );
}

export function Share({ outing: o, slug }: { outing: OutingPage; slug: string }) {
  const u = useUnits();
  const [link] = useState(() => (typeof window === "undefined" ? "" : `${window.location.origin}/clubs/${slug}/outings/${o.id}`));
  return <CopyText hint="Paste it into your club’s own email or page. Apex doesn’t send anything. The link only opens for members." id="summary" label={o.status === "closed" ? "Copy a link for members" : "Copy a summary"} text={o.status === "closed" ? `${o.title} is done. Were you there? Tell us how it went, it takes a few seconds (members only):\n${link}` : outingText(o, u, link)} />;
}

/** Notes members wrote to the leader who ran it. Nobody else gets this far. */
export function Notes({ hike, notes }: { hike: string; notes: NonNullable<OutingPage["notes"]> }) {
  const { run, busy, error } = useDo();
  return (
    <section aria-labelledby="private">
      <h2 className="mb-1 font-display font-bold text-[1.5rem] tracking-[-0.025em]" id="private">
        Notes to you
      </h2>
      <p className="text-[14.5px] text-muted-ink">Only you can read these. Please don’t pass them on.</p>
      {error && <p className="mt-2 text-[15px] text-d5">{error}</p>}
      <ul className="mt-2 divide-y divide-line">
        {notes.map((n) => (
          <li className="py-4" key={n.person}>
            <p className="font-semibold text-[15.5px]">{n.name}</p>
            <p className="mt-0.5 whitespace-pre-line break-words text-[16px] leading-relaxed">{n.body}</p>
            <div className="mt-1 flex flex-wrap gap-x-5">
              <button className="min-h-11 text-[14.5px] text-muted-ink underline underline-offset-4 disabled:opacity-50" disabled={!!busy} onClick={() => void run("remove_hike_note", { p_hike: hike, p_person: n.person, p_report: false })} type="button">
                Delete
              </button>
              <Confirm ask="It’s deleted here, and Apex looks at it. They aren’t told who reported it." look="plain" onYes={async () => void (await run("remove_hike_note", { p_hike: hike, p_person: n.person, p_report: true }))} yes="Report and delete">
                Report
              </Confirm>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Closing an outing, or putting a closed one right. */
export function CloseForm({ outing: o, routes, today, fixing = false, onDone }: { outing: OutingPage; routes: Route[]; today: string; fixing?: boolean; onDone?: () => void }) {
  const u = useUnits();
  const { run, busy, error, setError } = useDo();
  const d = o.done;
  const [planned, setPlanned] = useState(d ? d.as_planned : true);
  const [far, setFar] = useState(lengthText(d?.distance_m ?? o.distance_m, u));
  const [up, setUp] = useState(climbText(d ? d.gain_m : o.gain_m, u));
  const [route, setRoute] = useState(d ? (d.route?.id ?? "") : o.route_id);
  const [variation, setVariation] = useState(d?.variation ?? "");
  const [day, setDay] = useState(o.hike_on);
  const [why, setWhy] = useState("");

  async function save(e: FormEvent) {
    e.preventDefault();
    const distance_m = typedLength(far, u);
    const gain_m = up.trim() ? typedClimb(up, u) : null;
    if (!planned && distance_m === null) return setError("Type how far you went, like 4.5.");
    if (!planned && up.trim() && gain_m === null) return setError("Type the climb as a number, or leave it empty.");
    const done = await run("close_club_hike", { p_hike: o.id, p_version: o.version, p: { ...(planned ? { as_planned: true } : { distance_m, gain_m, route_id: route || null, variation }), ...(fixing && { hike_on: day, correction: why }) } });
    if (done.ok) onDone?.();
  }

  return (
    <form className="mt-8 scroll-mt-6 rounded-[28px] bg-white p-5 ring-2 ring-forest sm:p-8" id="close" noValidate onSubmit={save}>
      <h2 className="font-display font-extrabold text-[clamp(1.5rem,5vw,2rem)] leading-tight tracking-[-0.03em]">{fixing ? "Correct this outing" : "Close this outing"}</h2>
      <p className="mt-1.5 max-w-[60ch] text-[15.5px] text-muted-ink leading-relaxed">{fixing ? "Members who already answered are shown what you changed." : "Once everyone’s back. It counts as one club outing, and members can say how it went."}</p>
      <fieldset className="mt-5 space-y-2.5">
        <legend className="sr-only">Which route did you walk?</legend>
        <Choice checked={planned} name="walked" onChange={() => setPlanned(true)} title="We walked it as planned" value="planned">
          {o.route_name}, {length(o.distance_m, u)}
        </Choice>
        <Choice checked={!planned} name="walked" onChange={() => setPlanned(false)} title="It was different on the day" value="other" />
      </fieldset>
      {!planned && (
        <div className="mt-5 space-y-5">
          <div className="grid max-w-sm grid-cols-2 gap-4">
            <Field id="far" inputMode="decimal" label={`Distance (${u})`} maxLength={7} onChange={(e) => setFar(e.target.value)} value={far} />
            <Field id="up" inputMode="numeric" label={`Climb (${climbUnit(u)})`} maxLength={7} onChange={(e) => setUp(e.target.value)} value={up} />
          </div>
          <div className="max-w-xl">
            <label className="block font-semibold text-[15px]" htmlFor="walked-route">
              Which route was it?
            </label>
            <select className={`${inputClass} mt-2`} id="walked-route" onChange={(e) => setRoute(e.target.value)} value={route}>
              <option value="">Not one in the library</option>
              {!routes.some((r) => r.id === o.route_id) && <option value={o.route_id}>{o.route_name}</option>}
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.area && `, ${r.area}`}
                </option>
              ))}
            </select>
          </div>
          <div className="max-w-xl">
            <Field hint="“Cut the last loop, thunder.” Every member sees it." id="variation" label="What was different? (optional)" maxLength={200} onChange={(e) => setVariation(e.target.value)} value={variation} />
          </div>
        </div>
      )}
      {fixing && (
        <div className="mt-5 grid max-w-2xl gap-5 sm:grid-cols-[13rem_1fr]">
          <Field id="fixed-day" label="Day" max={today} onChange={(e) => setDay(e.target.value)} type="date" value={day} />
          <Field hint="Needed if the route, distance or day changes. Changing the route once answers have been counted takes this outing out of “Would repeat” for good." id="why" label="What did you correct?" maxLength={200} onChange={(e) => setWhy(e.target.value)} value={why} />
        </div>
      )}
      {error && (
        <div className="mt-5">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <Button busy={!!busy} type="submit">
          {busy ? "Saving…" : fixing ? "Save the correction" : "Close outing"}
        </Button>
        {onDone && (
          <Button look="plain" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

export function OutingActions({ outing: o, slug, routes, today }: { outing: OutingPage; slug: string; routes: Route[]; today: string }) {
  const { run, busy, error } = useDo();
  const router = useRouter();
  const [fixing, setFixing] = useState(false);
  if (o.status === "cancelled") return null;
  if (fixing) return <CloseForm fixing onDone={() => setFixing(false)} outing={o} routes={routes} today={today} />;
  return (
    <section aria-label="For leaders" className="mt-12 border-line border-t pt-6">
      {error && (
        <div className="mb-4">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        {o.status === "draft" && (
          <Button busy={busy === "publish_club_hike"} disabled={!!busy} onClick={() => void run("publish_club_hike", { p_hike: o.id, p_version: o.version })}>
            Post to members
          </Button>
        )}
        {o.status === "closed" && (
          <Button look="plain" onClick={() => setFixing(true)}>
            Correct something
          </Button>
        )}
        <Confirm ask={o.status === "closed" ? "It stops counting, and members’ answers about it are hidden. This can’t be undone." : o.status === "draft" ? "Only leaders have seen it. This can’t be undone." : "Members see that it’s called off. Tell them through your club’s own channel too: Apex doesn’t message anyone. This can’t be undone."} onYes={async () => {
            const gone = await run("cancel_club_hike", { p_hike: o.id, p_version: o.version });
            if (gone.ok && o.status === "draft") router.replace(`/clubs/${slug}/outings`);
          }} yes={o.status === "draft" ? "Delete the draft" : "Call it off"}>
          {o.status === "closed" ? "It never happened" : o.status === "draft" ? "Delete the draft" : "Call it off"}
        </Confirm>
      </div>
    </section>
  );
}
