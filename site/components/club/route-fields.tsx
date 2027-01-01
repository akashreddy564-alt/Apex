"use client";

import { useState } from "react";

import { Area, Ask, Chip, Field } from "@/components/account/ui";
import { PACE_MEANS, PACES, SHAPES, TERRAIN, type Ground, type Pace, type Route, type Shape } from "@/lib/club";
import { climbText, climbUnit, lengthText, typedClimb, typedLength, useUnits, type Units } from "@/lib/units";

/** A route as it's being typed. Numbers stay as typed until they're saved. */
export interface RouteDraft {
  name: string;
  area: string;
  shape: Shape;
  distance: string;
  gain: string;
  pace: Pace | null;
  terrain: Ground[];
  warnings: string;
  trail: { id: string; name: string } | null;
  made_from: "catalog" | "typed" | "file";
  /** Set when the numbers came from somewhere exact, and dropped once they're edited. */
  exact: { distance_m: number; gain_m: number | null } | null;
}
export const emptyRoute: RouteDraft = { name: "", area: "", shape: "unknown", distance: "", gain: "", pace: null, terrain: [], warnings: "", trail: null, made_from: "typed", exact: null };

export const draftOf = (r: Route, u: Units): RouteDraft => ({ name: r.name, area: r.area, shape: r.shape, distance: lengthText(r.distance_m, u), gain: climbText(r.gain_m, u), pace: r.pace, terrain: r.terrain, warnings: r.warnings, trail: r.trail, made_from: "typed", exact: { distance_m: r.distance_m, gain_m: r.gain_m } });

/** What's wrong, or the route as the database takes it. */
export function readRoute(d: RouteDraft, u: Units): { ok: true; p: Record<string, unknown> } | { ok: false; wrong: { name?: string; distance?: string; gain?: string } } {
  const distance_m = d.exact?.distance_m ?? typedLength(d.distance, u);
  const gain_m = d.exact ? d.exact.gain_m : d.gain.trim() ? typedClimb(d.gain, u) : null;
  const wrong = {
    ...(d.name.trim().length < 2 && { name: "Give the route a name." }),
    ...((distance_m === null || distance_m < 100 || distance_m > 500_000) && { distance: "Type the whole distance, like 4.5." }),
    ...(d.gain.trim() && gain_m === null && { gain: "Type the climb as a number, or leave it empty." }),
  };
  if (Object.keys(wrong).length) return { ok: false, wrong };
  return { ok: true, p: { name: d.name, area: d.area, shape: d.shape, distance_m, gain_m, pace: d.pace, terrain: d.terrain, warnings: d.warnings, trail_id: d.trail?.id ?? null, made_from: d.made_from } };
}

export function RouteFields({ value: d, onChange, wrong, id, pace = true, warnings = true }: { value: RouteDraft; onChange: (d: RouteDraft) => void; wrong: { name?: string; distance?: string; gain?: string }; id: string; pace?: boolean; warnings?: boolean }) {
  const u = useUnits();
  const [shown, setShown] = useState(u);
  const set = (more: Partial<RouteDraft>) => onChange({ ...d, ...more });
  // Units are only known once the page is running; numbers from elsewhere follow them.
  if (shown !== u) {
    setShown(u);
    const m = d.exact ?? { distance_m: typedLength(d.distance, shown), gain_m: typedClimb(d.gain, shown) };
    onChange({ ...d, distance: lengthText(m.distance_m, u), gain: climbText(m.gain_m, u) });
  }
  return (
    <div className="space-y-6">
      <div className="grid gap-6 sm:grid-cols-2">
        <Field error={wrong.name} hint="The exact way you walk it, like “Short loop by the creek”." id={`${id}-name`} label="Route name" maxLength={80} onChange={(e) => set({ name: e.target.value })} value={d.name} />
        <Field hint="Not anyone’s address." id={`${id}-area`} label="Park or area (optional)" maxLength={80} onChange={(e) => set({ area: e.target.value })} value={d.area} />
      </div>
      <div className="grid max-w-md grid-cols-2 gap-4">
        <Field error={wrong.distance} id={`${id}-distance`} inputMode="decimal" label={`Whole distance (${u})`} maxLength={7} onChange={(e) => set({ distance: e.target.value, exact: null })} value={d.distance} />
        <Field error={wrong.gain} id={`${id}-gain`} inputMode="numeric" label={`Climb (${climbUnit(u)})`} maxLength={7} onChange={(e) => set({ gain: e.target.value, exact: null })} placeholder="If you know it" value={d.gain} />
      </div>
      <Ask legend="Shape">
        {(Object.keys(SHAPES) as Shape[]).map((s) => (
          <Chip key={s} on={d.shape === s} onClick={() => set({ shape: s })}>
            {s === "unknown" ? "Not sure" : SHAPES[s]}
          </Chip>
        ))}
      </Ask>
      {pace && <PaceAsk onChange={(p) => set({ pace: p })} value={d.pace} />}
      <Ask hint="Pick all that matter. Leave it empty if you don’t know." legend="Terrain">
        {(Object.keys(TERRAIN) as Ground[]).map((g) => (
          <Chip key={g} on={d.terrain.includes(g)} onClick={() => set({ terrain: d.terrain.includes(g) ? d.terrain.filter((x) => x !== g) : [...d.terrain, g] })}>
            {TERRAIN[g]}
          </Chip>
        ))}
      </Ask>
      {warnings && <Area hint="What someone should know before they come. Shown to every member." id={`${id}-warnings`} label="Warning (optional)" maxLength={400} onChange={(e) => set({ warnings: e.target.value })} rows={2} value={d.warnings} />}
    </div>
  );
}

export function PaceAsk({ value, onChange }: { value: Pace | null; onChange: (p: Pace | null) => void }) {
  return (
    <Ask hint={value ? PACE_MEANS[value] : "How the club usually walks it. Not how hard the route is."} legend="Pace">
      {(Object.keys(PACES) as Pace[]).map((p) => (
        <Chip key={p} on={value === p} onClick={() => onChange(value === p ? null : p)}>
          {PACES[p]}
        </Chip>
      ))}
    </Ask>
  );
}
