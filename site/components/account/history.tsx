"use client";

import { climb, count, distance, plural, useUnits } from "@/lib/units";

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

const EVEREST_M = 8849;

/** Everything someone has hiked, in a sentence and a row per year. */
export function History({ summary }: { summary: Summary }) {
  const units = useUnits();
  const { years } = summary;
  const top = Math.max(1, ...years.map((y) => Number(y.gain_m)));
  const since = summary.first_at ? new Date(summary.first_at).toLocaleDateString("en-US", { month: "long", year: "numeric" }) : null;
  const everests = summary.gain_m / EVEREST_M;
  return (
    <div>
      <p className="max-w-[24ch] font-display font-extrabold text-[clamp(1.8rem,5vw,3rem)] leading-[1.05] tracking-[-0.03em]">
        {plural(summary.hikes, "hike")}
        {/* Hikes confirmed with a club have no distance. */}
        {summary.km > 0 && `, ${distance(summary.km, units)} and ${climb(summary.gain_m, units)} of climbing`}
        {since && years.length > 0 && ` since ${since}`}.
      </p>
      <p className="mt-4 text-[1.05rem] text-muted-ink leading-relaxed">
        {plural(summary.trails, "different trail")}
        {summary.longest_km ? `, and ${distance(summary.longest_km, units)} on the longest` : ""}.
        {everests >= 1.5 && ` That’s Everest from sea level ${count(Math.floor(everests))}${everests % 1 >= 0.5 ? "½" : ""} times.`}
      </p>
      {years.length > 1 && (
        <table className="mt-8 w-full max-w-3xl border-collapse text-[15px] tabular-nums">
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
                      <span aria-hidden className="block h-4 rounded-r-[4px] bg-climb" style={{ width: `${Math.max(1, (Number(y.gain_m) / top) * 100)}%` }} />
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
