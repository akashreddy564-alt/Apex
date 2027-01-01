"use client";

import { useState } from "react";

import { Ask, Chip, Field } from "@/components/account/ui";
import { EFFORTS, PACES, TERRAIN, type Ground, type Pace, type Wants } from "@/lib/club";
import { tidy } from "@/lib/finder";
import { climbText, climbUnit, lengthText, typedClimb, typedLength, useUnits } from "@/lib/units";

import { EffortMark } from "./facts";

const flip = <T extends string>(all: T[] | undefined, one: T): T[] => (all?.includes(one) ? all.filter((x) => x !== one) : [...(all ?? []), one]);

/** A number typed in the reader's units and kept in metres. It's only passed on once it makes sense. */
function Amount({ id, label, value, kind, onChange }: { id: string; label: string; value: number | undefined; kind: "length" | "climb"; onChange: (m: number | undefined) => void }) {
  const u = useUnits();
  const show = kind === "length" ? lengthText : climbText;
  const take = kind === "length" ? typedLength : typedClimb;
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? show(value, u);
  const bad = typed !== null && typed.trim() !== "" && take(typed, u) === null;
  return (
    <Field
      error={bad ? "Type a number." : null}
      id={id}
      inputMode="decimal"
      label={label}
      maxLength={7}
      onBlur={() => !bad && setTyped(null)}
      onChange={(e) => {
        setTyped(e.target.value);
        const m = take(e.target.value, u);
        if (m !== null || !e.target.value.trim()) onChange(m ?? undefined);
      }}
      placeholder="Any"
      value={text}
    />
  );
}

/** Everything a search can ask for. Each part is optional. */
export function WantsForm({ value: w, onChange, name }: { value: Wants; onChange: (w: Wants) => void; name: string }) {
  const u = useUnits();
  const set = (more: Partial<Wants>) => onChange(tidy({ ...w, ...more }));
  return (
    <div className="space-y-7">
      <div className="grid max-w-xl grid-cols-2 gap-4 sm:grid-cols-3">
        <Amount id={`${name}-min`} kind="length" label={`From (${u})`} onChange={(m) => set({ min_m: m })} value={w.min_m} />
        <Amount id={`${name}-max`} kind="length" label={`To (${u})`} onChange={(m) => set({ max_m: m })} value={w.max_m} />
        <Amount id={`${name}-climb`} kind="climb" label={`Most climb (${climbUnit(u)})`} onChange={(m) => set({ max_gain_m: m })} value={w.max_gain_m} />
      </div>
      <Ask hint="How the group walks. Not how hard the route is." legend="Pace">
        {(Object.keys(PACES) as Pace[]).map((p) => (
          <Chip key={p} on={!!w.paces?.includes(p)} onClick={() => set({ paces: flip(w.paces, p) })}>
            {PACES[p]}
          </Chip>
        ))}
      </Ask>
      <Ask hint="Worked out from distance and climb with the Shenandoah formula. Pick as many as you like." legend="Estimated effort">
        {EFFORTS.map((e, i) => (
          <Chip key={e} on={!!w.levels?.map(String).includes(String(i))} onClick={() => set({ levels: flip(w.levels?.map(String), String(i)) })}>
            <span className="inline-flex items-center gap-2">
              <EffortMark className={w.levels?.map(String).includes(String(i)) ? "text-paper" : ""} level={i} />
              {e}
            </span>
          </Chip>
        ))}
      </Ask>
      <Ask legend="Leave out routes with">
        {(["rocky", "roots", "steep", "crossings", "scramble", "exposed"] as Ground[]).map((g) => (
          <Chip key={g} on={!!w.avoid?.includes(g)} onClick={() => set({ avoid: flip(w.avoid, g) })}>
            {TERRAIN[g]}
          </Chip>
        ))}
      </Ask>
    </div>
  );
}
