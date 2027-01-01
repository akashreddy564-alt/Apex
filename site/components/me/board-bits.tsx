"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Chip, inputClass, Tabs } from "@/components/account/ui";
import { EffortMark } from "@/components/club/facts";
import { bands, placeWords, type Board } from "@/lib/boards";
import { effort, EFFORTS } from "@/lib/club";
import { climb, length, plural, useUnits } from "@/lib/units";
import { cn } from "@/lib/utils";

export function BoardFilters({ show, level, min, max, groups }: { show: string; level: string | null; min?: number; max?: number; groups: { id: string; name: string }[] }) {
  const u = useUnits();
  const router = useRouter();
  const [busy, start] = useTransition();
  const go = (next: { show?: string; level?: string | null; min?: number; max?: number }) => {
    const all = { show, level, min, max, ...next };
    const q = new URLSearchParams();
    if (all.show !== "mine") q.set("show", all.show);
    if (all.level) q.set("effort", all.level);
    if (all.min !== undefined) q.set("min", String(all.min));
    if (all.max !== undefined) q.set("max", String(all.max));
    start(() => router.replace(`/rankings${q.size ? `?${q}` : ""}`, { scroll: false }));
  };
  const lists = [{ id: "mine", label: "My ranking" }, { id: "friends", label: "Friends" }, ...groups.map((g) => ({ id: g.id, label: g.name }))];
  return (
    <div aria-busy={busy} className={cn("space-y-5 transition-opacity", busy && "opacity-60")}>
      {lists.length <= 4 ? (
        <Tabs label="Whose ranking" onChange={(id) => go({ show: id })} options={lists} value={show} />
      ) : (
        <select aria-label="Whose ranking" className={`${inputClass} max-w-sm`} onChange={(e) => go({ show: e.target.value })} value={show}>
          {lists.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      )}
      <div aria-label="Estimated effort" className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&>*]:shrink-0" role="group">
        {[...EFFORTS.map((label, i) => ({ id: String(i), label: label as string })), { id: "none", label: "Not rated" }].map((e) => (
          <Chip key={e.id} on={level === e.id} onClick={() => go({ level: level === e.id ? null : e.id })}>
            {e.label}
          </Chip>
        ))}
      </div>
      <div aria-label="Distance" className="-mx-5 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&>*]:shrink-0" role="group">
        {bands(u).map((b) => {
          const on = min === b.min_m && max === b.max_m;
          return (
            <Chip key={b.label} on={on} onClick={() => go(on ? { min: undefined, max: undefined } : { min: b.min_m, max: b.max_m })}>
              {b.label}
            </Chip>
          );
        })}
      </div>
    </div>
  );
}

export function BoardRow({ r, level, ranged, some }: { r: Board; level: string | null; ranged: boolean; some: boolean }) {
  const u = useUnits();
  return (
    <li className="grid grid-cols-[2.6rem_1fr_auto] items-center gap-x-3 py-4 sm:grid-cols-[3.4rem_1fr_auto]">
      <span aria-hidden className="font-display font-extrabold text-[1.5rem] leading-none tracking-[-0.03em] tabular-nums">
        {r.place}
      </span>
      <div className="min-w-0">
        <p className="break-words font-semibold text-[17px] leading-snug">{r.trail_name}</p>
        <p className="text-[15px] text-muted-ink">{r.region}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-[15px]">
          {r.distance_m !== null && <span className="font-semibold text-distance">{length(r.distance_m, u)}</span>}
          {r.gain_m !== null && <span className="font-semibold text-climb">↑ {climb(r.gain_m, u)}</span>}
          <span className="inline-flex items-center gap-1.5">
            <EffortMark level={r.level} /> {effort(r.level)}
          </span>
          {r.own && <span className="text-[14px] text-muted-ink">from your own hike</span>}
        </p>
        <p className="mt-1 text-[14.5px] text-muted-ink">
          {[some && placeWords(r.place, r.total, level, ranged), some && r.overall !== undefined && `#${r.overall} overall`, r.rankers !== undefined && `Ranked by ${plural(r.rankers, "person", "people")}`].filter(Boolean).join(", ")}
        </p>
      </div>
      <span className="text-right font-display font-bold text-[1.25rem] tabular-nums">
        {r.score.toFixed(1)}
        <span className="sr-only"> out of 10</span>
      </span>
    </li>
  );
}
