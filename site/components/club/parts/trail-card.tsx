"use client";

import { motion } from "motion/react";
import { useMemo, useState } from "react";

import { AreaSparkline } from "@/components/bklit/sparkline";
import { climb, distance, plural, useUnits } from "@/lib/units";
import { cn } from "@/lib/utils";

/** The public trail's own shape from Apex's map. Never anyone's hike. */
export interface TrailShape {
  id: string;
  path: { coordinates?: [number, number][] } | null;
  elevation_profile: unknown;
}

function fit(path: TrailShape["path"], w: number, h: number): string | null {
  const c = path?.coordinates;
  if (!c || c.length < 3) return null;
  const squeeze = Math.cos((c[0]![1] * Math.PI) / 180);
  const xs = c.map((p) => p[0] * squeeze);
  const ys = c.map((p) => -p[1]);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [dx, dy] = [Math.max(...xs) - x0, Math.max(...ys) - y0];
  const k = Math.min(w / (dx || 1e-9), h / (dy || 1e-9));
  return xs.map((x, i) => `${i ? "L" : "M"}${((x - x0) * k + (w - dx * k) / 2).toFixed(1)} ${((ys[i]! - y0) * k + (h - dy * k) / 2).toFixed(1)}`).join("");
}

function heights(profile: unknown): { m: number }[] {
  if (!Array.isArray(profile)) return [];
  return profile
    .map((p) => ({ m: Number(Array.isArray(p) ? p[1] : (p?.elevation_m ?? p?.elevation ?? Number.NaN)) }))
    .filter((p) => Number.isFinite(p.m));
}

export function TrailCard({ name, region, km, people, shape, big = false, className }: { className?: string; name: string; region: string; km: number; people: number; shape?: TrailShape; big?: boolean }) {
  const units = useUnits();
  const [at, setAt] = useState<number | null>(null);
  const line = useMemo(() => fit(shape?.path ?? null, 160, 90), [shape]);
  const high = useMemo(() => heights(shape?.elevation_profile), [shape]);
  const span = high.length > 2 ? Math.max(...high.map((p) => p.m)) - Math.min(...high.map((p) => p.m)) : 0;
  return (
    <li className={cn("relative flex flex-col overflow-hidden rounded-2xl", big ? "bg-forest text-paper col-span-2 sm:row-span-2" : "bg-white ring-1 ring-line", className)}>
      <div className={cn("relative flex-1", big ? "min-h-56 sm:min-h-72" : "min-h-28 sm:min-h-36")}>
        <Rings className={cn("absolute inset-0 size-full", big ? "text-paper/12" : "text-climb/14")} seed={name.length} />
        {line && (
          <svg aria-hidden className={cn("absolute inset-0 size-full p-5", big && "sm:p-9")} fill="none" viewBox="-4 -4 168 98">
            <motion.path
              d={line}
              initial={{ pathLength: 0 }}
              stroke={big ? "#e79a62" : "#94552a"}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={big ? 2 : 3}
              transition={{ duration: 1.7, ease: [0.77, 0, 0.175, 1] }}
              viewport={{ once: true, amount: 0.5 }}
              whileInView={{ pathLength: 1 }}
            />
          </svg>
        )}
      </div>
      {span > 0 && (
        <div aria-hidden className={cn("relative px-4 sm:px-5", big && "px-5")}>
          {at !== null && <span className="absolute -top-7 right-5 rounded-full bg-paper px-3 py-1 font-semibold text-[13px] text-ink tabular-nums">{climb(at, units)}</span>}
          <AreaSparkline animate={big} crosshair={big ? "dashed" : false} curve="monotone" interactive={big} onHoverChange={(_, d) => setAt(d ? d.m : null)} data={high} dataKey="m" fillOpacity={0.35} height={big ? 54 : 30} color={big ? "#f5f1e8" : "#1d4630"} strokeWidth={1.5} />
        </div>
      )}
      <div className={cn("p-4 pt-3 sm:p-5 sm:pt-3", big && "p-5")}>
        <h3 className={cn("break-words font-display font-bold leading-tight tracking-[-0.02em]", big ? "text-[1.6rem] sm:text-[2rem]" : "text-[1.12rem]")}>{name}</h3>
        <p className={cn("mt-1 text-[14.5px] leading-snug", big ? "text-paper/80" : "text-muted-ink")}>
          {[region, distance(km, units), span > 0 && `${climb(span, units)} low to high`].filter(Boolean).join(", ")}
        </p>
        <p className={cn("mt-2 font-semibold text-[14.5px]", !big && "text-climb")}>{plural(people, "person", "people")} from the club</p>
      </div>
    </li>
  );
}

/** Height lines for the background, like the paper map underneath. */
export function Rings({ className, seed = 3 }: { className?: string; seed?: number }) {
  const cx = 150 + ((seed * 37) % 100);
  const cy = 70 + ((seed * 23) % 50);
  return (
    <svg aria-hidden className={className} fill="none" preserveAspectRatio="xMidYMid slice" viewBox="0 0 400 200">
      {[22, 44, 68, 94, 122, 152, 184, 220, 260].map((r, i) => (
        <path
          d={`M${cx - r * 1.35} ${cy}C${cx - r * 1.2} ${cy - r * (0.95 + ((seed + i) % 3) * 0.06)} ${cx + r * 0.7} ${cy - r * 1.1} ${cx + r * 1.3} ${cy - r * 0.2}S${cx - r * 1.5} ${cy + r * 1.1} ${cx - r * 1.35} ${cy}Z`}
          key={r}
          stroke="currentColor"
          strokeWidth={1.3}
        />
      ))}
    </svg>
  );
}
