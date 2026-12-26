"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

import { EASE_OUT } from "@/components/landing/reveal";
import { cn } from "@/lib/utils";

import { MiniPoster } from "./poster";

/** A permit-sized card: a poster on top, a torn edge, then what to do. */
export function Ticket({ seed, cover, badge, children }: { seed: string; cover?: string | null; badge?: ReactNode; children: ReactNode }) {
  return (
    <motion.div animate={{ opacity: 1, y: 0 }} className="rounded-[28px] bg-white shadow-[0_1px_2px_rgb(28_33_30/0.08),0_18px_40px_-18px_rgb(28_33_30/0.28)]" initial={{ opacity: 0, y: 28 }} transition={{ duration: 0.7, ease: EASE_OUT }}>
      <div className="relative">
        <MiniPoster className={cn("rounded-t-[28px]", badge ? "h-44 sm:h-56" : "h-36 sm:h-48")} cover={cover} seed={seed} />
        {badge && <div className="absolute inset-x-0 -bottom-12 flex justify-center sm:-bottom-14">{badge}</div>}
      </div>
      <div className={cn("px-5 pb-8 sm:px-10 sm:pb-10", badge ? "pt-16 sm:pt-20" : "pt-7 sm:pt-9")}>{children}</div>
    </motion.div>
  );
}

/** Where the ticket tears: a dotted line with a bite out of each side. */
export function Tear() {
  return (
    <div aria-hidden className="relative -mx-5 my-7 sm:-mx-10">
      <span className="absolute -top-2.5 -left-2.5 size-5 rounded-full bg-paper" />
      <span className="absolute -top-2.5 -right-2.5 size-5 rounded-full bg-paper" />
      <span className="mx-6 block border-ink/25 border-t-2 border-dotted" />
    </div>
  );
}
