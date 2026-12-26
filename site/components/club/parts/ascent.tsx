"use client";

import { motion, useInView } from "motion/react";
import { useId, useRef } from "react";

import { climb, count, roughClimb, useUnits } from "@/lib/units";

/** Real summits, in meters above sea level. */
const PEAKS = [
  { name: "Kuwohi", m: 2025 },
  { name: "Whitney", m: 4421 },
  { name: "Kilimanjaro", m: 5895 },
  { name: "Denali", m: 6190 },
  { name: "Everest", m: 8849 },
];
const TOP = PEAKS[PEAKS.length - 1]!.m;

const W = 1000;
const H = 250;
const y = (m: number) => H - (m / 9600) * H;
const SHAPES = PEAKS.map((p, i) => {
  const x = W * ((i + 0.5) / PEAKS.length);
  const half = 78 + (p.m / TOP) * 22;
  const top = y(p.m);
  const h = H - top;
  return `M${x - half} ${H}L${x - half * 0.42} ${top + h * 0.46}L${x - half * 0.3} ${top + h * 0.4}L${x} ${top}L${x + half * 0.24} ${top + h * 0.3}L${x + half * 0.38} ${top + h * 0.34}L${x + half} ${H}Z`;
});

/** The climbing so far, as height above the sea, next to mountains people know. */
export function Ascent({ total, rough = false, who = "the club" }: { total: number; rough?: boolean; who?: string }) {
  const units = useUnits();
  const clip = useId();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.4 });
  if (total <= 0) return null;
  const laps = Math.floor(total / TOP);
  const level = laps ? total % TOP : total;
  // Past Everest every mountain stays full, and the words say how far up the next one they are.
  const mark = laps ? TOP : level;
  const passed = [...PEAKS].reverse().find((p) => p.m <= level);
  const next = PEAKS.find((p) => p.m > level)!;
  const left = rough ? "" : `${climb(next.m - level, units)} to go to ${next.name}`;
  const title = laps
    ? `Everest from sea level${laps === 1 ? "" : `, ${count(laps)} times`}`
    : passed
      ? `Higher than ${passed.name}`
      : `On the way up ${next.name}`;
  return (
    <div ref={ref}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="font-display font-bold text-[1.35rem] leading-tight tracking-[-0.02em] sm:text-[1.6rem]">{title}</p>
        {left && <p className="text-[15px] text-paper/80 tabular-nums">{laps ? `${climb(level, units)} up the next one` : left}</p>}
      </div>
      <p className="sr-only">
        Climbing by {who}, added up from sea level: {rough ? roughClimb(total, units) : climb(total, units)}.
      </p>
      <div aria-hidden className="mt-5">
        <svg className="block h-[clamp(110px,24vw,210px)] w-full overflow-visible" preserveAspectRatio="none" viewBox={`0 0 ${W} ${H}`}>
          <defs>
            <clipPath id={clip}>
              <motion.rect animate={{ y: seen ? y(mark) : H }} height={H} initial={{ y: H }} transition={{ type: "spring", duration: 1.6, bounce: 0.12 }} width={W} x={0} />
            </clipPath>
          </defs>
          {SHAPES.map((d, i) => (
            <path className="fill-paper/12" d={d} key={i} />
          ))}
          <g clipPath={`url(#${clip})`}>
            {SHAPES.map((d, i) => (
              <path d={d} fill={i % 2 ? "#cf7f48" : "#e0a06c"} key={i} />
            ))}
          </g>
          <motion.line animate={{ y1: seen ? y(mark) : H, y2: seen ? y(mark) : H }} initial={{ y1: H, y2: H }} stroke="#f5f1e8" strokeDasharray="5 5" strokeWidth={1.5} transition={{ type: "spring", duration: 1.6, bounce: 0.12 }} vectorEffect="non-scaling-stroke" x1={0} x2={W} />
        </svg>
        <div className="mt-2.5 grid grid-cols-5 border-paper/25 border-t pt-2.5 text-center">
          {PEAKS.map((p) => (
            <span className={p.m <= level || laps ? "text-paper" : "text-paper/70"} key={p.name}>
              <span className="block font-semibold text-[12px] sm:text-[15px]">{p.name}</span>
              <span className="block text-[11.5px] tabular-nums sm:text-[14px]">{climb(p.m, units)}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
