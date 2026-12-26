"use client";

import { motion } from "motion/react";

import { Face } from "@/components/account/ui";
import { cn } from "@/lib/utils";

export interface Stander {
  id: string;
  name: string;
  avatar?: string | null;
  place: number;
  /** 0 to 1, against the highest. */
  part: number;
  value: string;
  me?: boolean;
}

const LOOK = ["#1d4630", "#94552a", "#4f7257"];
const ORDER = ["order-2", "order-1", "order-3"];

/** The top three, each on a mountain as high as what they did. */
export function Podium({ people }: { people: Stander[] }) {
  return (
    <ol className="grid grid-cols-3 items-end">
      {people.slice(0, 3).map((p, i) => (
        <motion.li className={cn("relative flex min-w-0 flex-col items-center", ORDER[i], i === 0 && "z-10")} key={p.id} layout transition={{ type: "spring", duration: 0.7, bounce: 0.18 }}>
          <Face className={cn("ring-4 ring-[#fbf3e3]", i === 0 ? "size-16 text-[20px] sm:size-20 sm:text-[24px]" : "size-12 text-[15px] sm:size-14 sm:text-[17px]")} name={p.name} path={p.avatar} />
          <span className="mt-2 line-clamp-2 w-full px-1 text-center font-semibold text-[14px] leading-tight sm:text-[16px]">
            {p.name}
            {p.me && <span className="font-normal text-ink/75"> (you)</span>}
          </span>
          <span className="mt-0.5 text-[13.5px] text-ink/80 tabular-nums sm:text-[15px]">{p.value}</span>
          <motion.span
            animate={{ height: 62 + p.part * 108 }}
            aria-hidden
            className="relative mt-2 block w-[118%]"
            initial={{ height: 0 }}
            transition={{ type: "spring", duration: 0.9, bounce: 0.14, delay: 0.08 * (2 - i) }}
          >
            <svg className="absolute inset-0 size-full" preserveAspectRatio="none" viewBox="0 0 200 100">
              <path d="M0 100 58 38 66 42 100 0 128 32 137 29 200 100Z" fill={LOOK[i]} />
              <path d="M100 0 128 32 112 27 104 36 92 24 82 31 78 27Z" fill="#fff" fillOpacity=".9" />
            </svg>
            <span className={cn("absolute inset-x-0 bottom-2 text-center font-display font-extrabold text-paper leading-none", i === 0 ? "text-[2.4rem]" : "text-[1.8rem]")}>{p.place}</span>
          </motion.span>
          <span className="sr-only">Place {p.place}</span>
        </motion.li>
      ))}
    </ol>
  );
}
