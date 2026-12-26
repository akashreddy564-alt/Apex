"use client";

import { motion } from "motion/react";
import { useId, useState } from "react";

import type { Week } from "@/lib/clubs";
import { climb, distance, plural, shortDate, useUnits } from "@/lib/units";
import { cn } from "@/lib/utils";

/**
 * Twelve weeks of the club's climbing, drawn as the skyline it adds up to.
 * Every peak is one week. The last one is this week, so it's still growing.
 */
export function Ridge({ weeks, className }: { weeks: Week[]; className?: string }) {
  const units = useUnits();
  const clip = useId();
  const known = weeks.every((w) => w.gain_m !== null);
  const best = weeks.reduce((top, w, i) => ((w.gain_m ?? 0) > (weeks[top]?.gain_m ?? 0) ? i : top), 0);
  const [at, setAt] = useState<number | null>(null);
  const highest = weeks[best]?.gain_m ?? 0;
  if (!known || weeks.length < 2 || highest <= 0) return null;

  const W = 1200;
  const H = 200;
  const step = W / weeks.length;
  const x = (i: number) => step * (i + 0.5);
  const y = (m: number) => H - 14 - (m / highest) * (H - 34);
  const values = weeks.map((w) => w.gain_m ?? 0);
  // Valleys between weeks, so each week stands as its own peak.
  const points: [number, number][] = [[0, y((values[0] ?? 0) * 0.45)]];
  values.forEach((v, i) => {
    points.push([x(i), y(v)]);
    const next = values[i + 1];
    points.push([step * (i + 1), y((next === undefined ? v : Math.min(v, next)) * 0.6)]);
  });
  const line = (k: number) => points.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${(H - (H - py) * k).toFixed(1)}`).join("");
  const shown = at ?? best;
  const week = weeks[shown]!;
  const label = shown === weeks.length - 1 ? "This week so far" : `Week of ${shortDate(week.start)}`;

  return (
    <div className={cn("relative", className)}>
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-full mb-1 w-max max-w-[60vw] text-[14px] leading-snug transition-[left,right] duration-200 ease-out motion-reduce:transition-none"
        style={shown < weeks.length / 2 ? { left: `max(1.25rem, ${((shown + 0.5) / weeks.length) * 100}%)` } : { right: `max(1.25rem, ${((weeks.length - shown - 0.5) / weeks.length) * 100}%)`, textAlign: "right" }}
      >
        <span className="inline-block rounded-xl bg-white px-3.5 py-2 text-ink shadow-[0_2px_10px_rgb(28_33_30/0.12)]">
          <strong className="font-semibold tabular-nums">{climb(week.gain_m ?? 0, units)}</strong>
          <span className="block text-[13px] text-muted-ink">{at === null && shown !== weeks.length - 1 ? `Best week, ${shortDate(week.start)}` : label}</span>
        </span>
      </div>
      <motion.svg
        animate={{ scaleY: 1 }}
        aria-hidden
        className="block h-[clamp(110px,22vw,220px)] w-full touch-pan-y"
        initial={{ scaleY: 0.12 }}
        onPointerLeave={() => setAt(null)}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setAt(Math.min(weeks.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * weeks.length))));
        }}
        preserveAspectRatio="none"
        style={{ transformOrigin: "50% 100%" }}
        transition={{ type: "spring", duration: 1.2, bounce: 0.16, delay: 0.25 }}
        viewBox={`0 0 ${W} ${H}`}
      >
        <defs>
          <clipPath id={clip}>
            <path d={`${line(1)}V${H}H0Z`} />
          </clipPath>
        </defs>
        <path className="fill-forest" d={`${line(1)}V${H}H0Z`} />
        <g clipPath={`url(#${clip})`} fill="none" stroke="#f5f1e8" strokeOpacity={0.13}>
          {[0.86, 0.72, 0.58, 0.44, 0.3].map((k) => (
            <path d={line(k)} key={k} strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
        <line stroke="#f5f1e8" strokeOpacity={0.55} strokeWidth={1} vectorEffect="non-scaling-stroke" x1={x(shown)} x2={x(shown)} y1={y(values[shown] ?? 0)} y2={H} />
      </motion.svg>
      <table className="sr-only">
        <caption>The club’s last 12 weeks</caption>
        <thead>
          <tr>
            <th scope="col">Week of</th>
            <th scope="col">Climbed</th>
            <th scope="col">Distance</th>
            <th scope="col">Hikes</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((w) => (
            <tr key={w.start}>
              <th scope="row">{shortDate(w.start)}</th>
              <td>{climb(w.gain_m ?? 0, units)}</td>
              <td>{distance(w.km ?? 0, units)}</td>
              <td>{plural(w.hikes ?? 0, "hike")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
