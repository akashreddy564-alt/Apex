"use client";

import { motion } from "motion/react";

import { Ascent } from "@/components/club/parts/ascent";
import { Roll } from "@/components/club/parts/bits";
import { climb, climbUnit, count, distance, plural, useUnits } from "@/lib/units";

export interface Summary {
  hikes: number;
  km: number;
  gain_m: number;
  trails: number;
  imported: number;
  first_at: string | null;
  last_at: string | null;
  longest_km: number | null;
  years: { year: number; hikes: number; km: number; gain_m: number }[];
}

/** Everything someone has hiked: the totals, how high that is, and a row per year. */
export function History({ summary }: { summary: Summary }) {
  const units = useUnits();
  const { years } = summary;
  const top = Math.max(1, ...years.map((y) => Number(y.gain_m)));
  const since = summary.first_at ? new Date(summary.first_at).toLocaleDateString("en-US", { month: "long", year: "numeric" }) : null;
  return (
    <div>
      <div className="rounded-[28px] bg-forest text-paper">
        <div className="grid gap-x-14 gap-y-10 px-5 pt-8 pb-10 sm:px-10 sm:pt-10 lg:grid-cols-[1fr_1.15fr] lg:items-end">
          <div>
            {/* Hikes confirmed with a club have no distance. */}
            {summary.km > 0 ? (
              <>
                <p className="whitespace-nowrap font-display font-extrabold text-[clamp(3rem,13vw,5.2rem)] leading-none tracking-[-0.045em] tabular-nums">
                  <Roll value={units === "mi" ? summary.gain_m * 3.28084 : summary.gain_m} />
                  <span className="ml-1.5 font-bold text-[0.36em] tracking-normal">{climbUnit(units)}</span>
                </p>
                <p className="mt-2 text-[1.05rem] text-paper/85">climbed{since && years.length > 0 && ` since ${since}`}</p>
                <p className="mt-6 max-w-[34ch] font-display font-bold text-[1.35rem] leading-snug tracking-[-0.02em]">
                  {plural(summary.hikes, "hike")}, {distance(summary.km, units)}, {plural(summary.trails, "trail")}
                </p>
                {!!summary.longest_km && <p className="mt-1 text-[15.5px] text-paper/85">Longest: {distance(summary.longest_km, units)}</p>}
              </>
            ) : (
              <p className="max-w-[24ch] font-display font-extrabold text-[clamp(1.8rem,5vw,3rem)] leading-[1.05] tracking-[-0.03em]">
                {plural(summary.hikes, "hike")} on {plural(summary.trails, "trail")}
              </p>
            )}
          </div>
          <Ascent total={Number(summary.gain_m)} who="you" />
        </div>
      </div>
      {years.length > 1 && (
        <table className="mt-10 w-full border-collapse text-[15px] tabular-nums">
          <caption className="sr-only">Your hiking by year</caption>
          <thead className="text-left text-[14px] text-muted-ink">
            <tr className="border-line border-b">
              <th className="py-2 font-medium" scope="col">Year</th>
              <th className="w-full px-4 py-2 font-medium" scope="col">Climbed</th>
              <th className="py-2 text-right font-medium" scope="col">Hikes</th>
              <th className="hidden py-2 pl-6 text-right font-medium sm:table-cell" scope="col">Distance</th>
            </tr>
          </thead>
          <tbody>
            {[...years].reverse().map((y) => (
              <tr className="border-line border-b" key={y.year}>
                <th className="py-2.5 text-left font-semibold" scope="row">{y.year}</th>
                <td className="px-4 py-2.5">
                  <span className="flex items-center gap-3">
                    <span className="min-w-0 flex-1">
                      <motion.span aria-hidden className="block h-4 rounded-r-[4px] bg-climb" initial={{ width: 0 }} style={{ maxWidth: "100%" }} transition={{ type: "spring", duration: 0.9, bounce: 0.1 }} viewport={{ once: true }} whileInView={{ width: `${Math.max(1, (Number(y.gain_m) / top) * 100)}%` }} />
                    </span>
                    <span className="w-[5.6rem] shrink-0 whitespace-nowrap text-right">{climb(y.gain_m, units)}</span>
                  </span>
                </td>
                <td className="py-2.5 text-right">{count(y.hikes)}</td>
                <td className="hidden whitespace-nowrap py-2.5 pl-6 text-right sm:table-cell">{distance(y.km, units)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
