"use client";

import { motion } from "motion/react";

import { cn } from "@/lib/utils";

export interface Sign {
  id: string;
  place: number;
  name: string;
  region: string;
  score: string;
}

const LEAN = [-0.7, 0.5, -0.4, 0.8, -0.6];

/** Favorite trails on a trailhead post: brown boards with routed letters. */
export function Signs({ list }: { list: Sign[] }) {
  return (
    <div className="relative mx-auto w-full max-w-xl overflow-x-clip pt-3">
      <span aria-hidden className="absolute top-0 -bottom-2 left-[22%] w-5 rounded-t-[4px] bg-[linear-gradient(90deg,#6b4a30,#8a6243_45%,#5b3d27)] sm:w-6" />
      <ol className="relative space-y-3">
        {list.map((s, i) => (
          <motion.li
            className={cn("relative", i % 2 ? "ml-4 sm:ml-10" : "mr-4 sm:mr-10")}
            initial={{ opacity: 0, x: i % 2 ? 26 : -26, rotate: 0 }}
            key={s.id}
            style={{ transformOrigin: "24% 50%" }}
            transition={{ type: "spring", duration: 0.7, bounce: 0.25, delay: i * 0.07 }}
            viewport={{ once: true, amount: 0.6 }}
            whileInView={{ opacity: 1, x: 0, rotate: LEAN[i % 5] }}
          >
            <div className="flex min-h-[66px] items-center gap-3.5 bg-[#5a3822] bg-[repeating-linear-gradient(178deg,rgb(255_255_255/0.035)_0_2px,transparent_2px_9px)] py-2.5 pr-9 pl-4 text-[#fbeed4] [clip-path:polygon(0_0,calc(100%-22px)_0,100%_50%,calc(100%-22px)_100%,0_100%)] sm:pl-5">
              <span className="w-6 shrink-0 text-center font-display font-extrabold text-[1.5rem] leading-none">{s.place}</span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 font-display font-bold text-[1.05rem] leading-tight tracking-[-0.01em] sm:text-[1.2rem]">{s.name}</span>
                {s.region && <span className="mt-0.5 block truncate text-[13.5px] text-[#fbeed4]/80">{s.region}</span>}
              </span>
              <span className="font-display font-extrabold text-[1.35rem] tabular-nums">{s.score}</span>
            </div>
          </motion.li>
        ))}
      </ol>
      <span aria-hidden className="mx-auto mt-2 block h-1.5 w-full rounded-full bg-raised" />
    </div>
  );
}
