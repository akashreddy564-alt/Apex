"use client";

import NumberFlow from "@number-flow/react";
import { motion } from "motion/react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

import { Face } from "@/components/account/ui";
import { count } from "@/lib/units";
import { cn } from "@/lib/utils";

export const HEAD = "font-display font-extrabold text-[clamp(1.8rem,3.4vw,2.5rem)] leading-[1.02] tracking-[-0.035em]";
export const CARD = "rounded-2xl bg-white ring-1 ring-line";

/** Overlapping faces, and how many more there are. */
export function Faces({ people, more = 0, ring = "ring-white", className }: { people: { name: string; path: string | null }[]; more?: number; ring?: string; className?: string }) {
  if (!people.length && !more) return null;
  return (
    <span aria-hidden className={cn("flex items-center", className)}>
      {people.map((p, i) => (
        <motion.span className="-ml-1.5 rounded-full first:ml-0" initial={{ opacity: 0, x: -10 }} key={`${p.name}${i}`} transition={{ type: "spring", duration: 0.5, bounce: 0.2, delay: i * 0.05 }} viewport={{ once: true }} whileInView={{ opacity: 1, x: 0 }}>
          <Face className={cn("size-9 text-[12.5px] ring-[2.5px]", ring)} name={p.name} path={p.path} />
        </motion.span>
      ))}
      {more > 0 && <span className={cn("-ml-1.5 inline-flex h-9 min-w-9 items-center justify-center rounded-full bg-raised px-2 font-semibold text-[13px] text-ink ring-[2.5px] first:ml-0", ring)}>+{count(more)}</span>}
    </span>
  );
}

/** A number that rolls up from nothing the first time, then to each new value. */
export function Roll({ value, digits = 0, significant }: { value: number; digits?: number; significant?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const next = requestAnimationFrame(() => setShown(value));
    return () => cancelAnimationFrame(next);
  }, [value]);
  return <NumberFlow format={significant ? { maximumSignificantDigits: significant } : { minimumFractionDigits: digits, maximumFractionDigits: digits }} locales="en-US" style={{ "--number-flow-mask-height": "0.12em" } as CSSProperties} value={shown} willChange />;
}

/** Comes up into place once, when it's reached. */
export function Rise({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 22 }} transition={{ duration: 0.6, delay, ease: [0.23, 1, 0.32, 1] }} viewport={{ once: true, amount: 0.15 }} whileInView={{ opacity: 1, y: 0 }}>
      {children}
    </motion.div>
  );
}

const PIECES = ["#1d4630", "#94552a", "#dc8b52", "#c99a2e", "#2f7a4a"];

/** Little pines and peaks fly out of whatever was pressed. */
export async function celebrate(from: Element | null) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  // Measured first: the button may be gone once the confetti has loaded.
  const box = from?.getBoundingClientRect();
  const confetti = (await import("canvas-confetti")).default;
  const origin = box ? { x: (box.left + box.width / 2) / window.innerWidth, y: (box.top + box.height / 2) / window.innerHeight } : { y: 0.6 };
  const shapes = [confetti.shapeFromPath({ path: "M10 0 17 9H13L20 18H0L7 9H3Z" }), confetti.shapeFromPath({ path: "M0 16 8 3 12 9 15 5 22 16Z" })];
  void confetti({ particleCount: 70, spread: 75, startVelocity: 34, gravity: 0.95, ticks: 170, scalar: 1.15, colors: PIECES, shapes, origin, zIndex: 80, disableForReducedMotion: true });
}
