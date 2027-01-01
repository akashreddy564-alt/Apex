"use client";

import { useState } from "react";

import { Button, inputClass } from "@/components/account/ui";
import type { Shape } from "@/lib/club";
import { askFor } from "@/lib/useDo";

import { Numbers } from "./facts";

export interface CatalogTrail {
  id: string;
  name: string;
  region: string;
  /** Null when the catalog doesn't know the whole hike. */
  distance_m: number | null;
  gain_m: number | null;
  shape: Shape | null;
  level: number | null;
}

/** Finds one trail in Apex's catalog. Nothing is matched for anyone: they choose it, and see its numbers first. */
export function CatalogSearch({ id, label, hint, onPick, pickLabel = "Use" }: { id: string; label: string; hint?: string; onPick: (t: CatalogTrail) => void; pickLabel?: string }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trails, setTrails] = useState<CatalogTrail[] | null>(null);
  async function look() {
    if (q.trim().length < 2) return;
    setBusy(true);
    setError(null);
    const got = await askFor<{ id: string }[]>("search_trails", { q: q.trim().slice(0, 80), lim: 6 });
    if (!got.ok) setError(got.message);
    else {
      const all: CatalogTrail[] = [];
      for (const t of got.data.slice(0, 6)) {
        const one = await askFor<CatalogTrail | null>("trail_as_hike", { p_trail: t.id });
        if (one.ok && one.data) all.push(one.data);
      }
      setTrails(all);
    }
    setBusy(false);
  }
  return (
    <div role="search">
      <label className="block font-semibold text-[15px]" htmlFor={id}>
        {label}
      </label>
      {hint && (
        <p className="mt-1 text-[14px] text-muted-ink leading-snug" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <div className="mt-2 flex max-w-xl gap-2">
        <input
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={inputClass}
          id={id}
          maxLength={80}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            void look();
          }}
          placeholder="Trail name"
          value={q}
        />
        <Button busy={busy} className="shrink-0" look="plain" onClick={() => void look()}>
          {busy ? "Looking…" : "Search"}
        </Button>
      </div>
      <div aria-live="polite">
        {error && <p className="mt-2 text-[15px] text-d5">{error}</p>}
        {trails?.length === 0 && !busy && <p className="mt-3 text-[15px] text-muted-ink">No trail by that name. You can carry on without one.</p>}
      </div>
      {!!trails?.length && (
        <ul className="mt-3 max-w-2xl divide-y divide-line rounded-2xl bg-white ring-1 ring-line">
          {trails.map((t) => (
            <li className="flex items-center justify-between gap-4 px-4 py-3" key={t.id}>
              <div className="min-w-0">
                <p className="break-words font-semibold text-[15.5px]">{t.name}</p>
                <p className="text-[14.5px] text-muted-ink">{t.region}</p>
                {t.distance_m === null ? <p className="mt-1 text-[14.5px]">Apex doesn’t know the whole hike here. You’ll fill in the numbers.</p> : <Numbers className="mt-1 text-[14.5px]" of={{ distance_m: t.distance_m, gain_m: t.gain_m, level: t.level, pace: null, shape: t.shape ?? "unknown" }} />}
              </div>
              <Button
                look="plain"
                onClick={() => {
                  onPick(t);
                  setTrails(null);
                  setQ("");
                }}
              >
                {pickLabel}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
