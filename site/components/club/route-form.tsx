"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button, Notice } from "@/components/account/ui";
import { PickOne } from "@/components/import/pick-one";
import { CARD, buttonClass } from "@/lib/look";
import { take, type Carried } from "@/lib/carry";
import type { ClubRef, Route } from "@/lib/club";
import { climbText, lengthText, useUnits, type Units } from "@/lib/units";
import { useDo } from "@/lib/useDo";

import { CatalogSearch } from "./catalog-search";
import { draftOf, emptyRoute, readRoute, RouteFields, type RouteDraft } from "./route-fields";

export const fromFile = (c: Carried, u: Units): Partial<RouteDraft> => ({ name: c.name, shape: c.shape, distance: lengthText(c.distance_m, u), gain: climbText(c.gain_m, u), made_from: "file", exact: { distance_m: c.distance_m, gain_m: c.gain_m } });

export function RouteForm({ club, route }: { club: ClubRef; route?: Route }) {
  const u = useUnits();
  const router = useRouter();
  const { run, busy, error } = useDo();
  const [d, setD] = useState<RouteDraft>(() => (route ? draftOf(route, u) : emptyRoute));
  const [wrong, setWrong] = useState({});
  const form = useRef<HTMLFormElement>(null);
  // Something a leader chose on the import page, waiting to be looked over.
  useEffect(() => {
    const c = route ? null : take();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- it can only be taken once the page is running
    if (c) setD((was) => ({ ...was, ...fromFile(c, u) }));
  }, [route, u]);

  async function save(status: "draft" | "shared") {
    const got = readRoute(d, u);
    setWrong(got.ok ? {} : got.wrong);
    if (!got.ok) return requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
    const saved = await run<string>("save_club_route", { p_club: club.id, p: { ...got.p, status }, p_route: route?.id ?? null, p_revision: route?.revision ?? null }, status);
    if (saved.ok) router.push(`/clubs/${club.slug}/routes/${saved.data}`);
  }

  return (
    <form
      className="max-w-3xl space-y-8"
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void save("shared");
      }}
      ref={form}
    >
      {!route && (
        <div className={`${CARD} space-y-6 p-5 sm:p-6`}>
          <CatalogSearch
            hint="Starts from a trail Apex knows. Then change it to the loop you really do."
            id="catalog"
            label="Start from the trail catalog"
            onPick={(t) => setD({ ...d, name: t.name, area: t.region, trail: { id: t.id, name: t.name }, made_from: "catalog", ...(t.distance_m !== null && { shape: t.shape ?? "unknown", distance: lengthText(t.distance_m, u), gain: climbText(t.gain_m, u), exact: { distance_m: t.distance_m, gain_m: t.gain_m } }) })}
          />
          <div className="border-line border-t pt-5">
            <PickOne onPick={(c) => setD({ ...d, ...fromFile(c, u) })} />
          </div>
        </div>
      )}
      <RouteFields id="route" onChange={setD} value={d} wrong={wrong} />
      {d.trail && (
        <p className="flex flex-wrap items-center gap-x-3 text-[15px]">
          Linked to the trail “{d.trail.name}”.
          <button className="min-h-11 underline underline-offset-4" onClick={() => setD({ ...d, trail: null })} type="button">
            Take the link off
          </button>
        </p>
      )}
      {route && !d.trail && <CatalogSearch hint="So Apex can tell who has this trail in their own log already. Only they see that." id="link" label="Link to a trail (optional)" onPick={(t) => setD({ ...d, trail: { id: t.id, name: t.name } })} pickLabel="Link" />}
      {error && <Notice tone="bad">{error}</Notice>}
      {route && route.led > 0 && <p className="max-w-[60ch] text-[15px] text-muted-ink">Outings already closed keep the numbers they were closed with.</p>}
      <div className="flex flex-wrap gap-3">
        <Button busy={busy === "shared"} disabled={!!busy} type="submit">
          {route?.status === "shared" ? "Save changes" : "Share with the club"}
        </Button>
        {route?.status !== "shared" && (
          <Button busy={busy === "draft"} disabled={!!busy} look="plain" onClick={() => void save("draft")}>
            Save as a draft
          </Button>
        )}
        <Link className={buttonClass("plain", "border-transparent")} href={route ? `/clubs/${club.slug}/routes/${route.id}` : `/clubs/${club.slug}/find`}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
