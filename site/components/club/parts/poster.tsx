"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useMemo, useRef, type ReactNode } from "react";

import { EASE_OUT } from "@/components/landing/reveal";
import { cn } from "@/lib/utils";

import { dice, landPath, skyline } from "./seed";

const FAR = "#c9c3a4";
const MID = "#8fa182";
const NEAR = "#4f7257";

/** Pines along the bottom edge, in the middle distance of a park poster. */
export function Pines({ seed, className, count = 9 }: { seed: string; className?: string; count?: number }) {
  const trees = useMemo(() => {
    const roll = dice(`${seed}pines`);
    return Array.from({ length: count }, (_, i) => ({ x: 14 + i * 26 + roll() * 14, h: 44 + roll() * 58 }));
  }, [seed, count]);
  return (
    <svg aria-hidden className={className} viewBox={`0 0 ${count * 26 + 34} 110`}>
      {trees.map((t, i) => (
        <path d={pine(t.x, 110, t.h)} fill="currentColor" key={i} />
      ))}
    </svg>
  );
}

export function pine(x: number, ground: number, h: number): string {
  const w = h * 0.24;
  const top = ground - h;
  return [0, 1, 2]
    .map((k) => {
      const from = top + h * 0.2 * k;
      const half = w * (0.55 + k * 0.32);
      return `M${x.toFixed(1)} ${from.toFixed(1)}L${(x + half).toFixed(1)} ${(from + h * 0.42).toFixed(1)}H${(x - half).toFixed(1)}Z`;
    })
    .join("") + `M${(x - h * 0.03).toFixed(1)} ${(ground - h * 0.2).toFixed(1)}h${(h * 0.06).toFixed(1)}V${ground}h-${(h * 0.06).toFixed(1)}Z`;
}

/**
 * Sky, sun and two far ranges, like a national park poster. The layers drift
 * apart a little as the page scrolls. `front` is the nearest range.
 */
export function Poster({ seed, cover, front, children, className, still = false }: { seed: string; cover?: string | null; front?: ReactNode; children?: ReactNode; className?: string; still?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const calm = useReducedMotion() || still;
  const slow = useTransform(scrollYProgress, [0, 1], [0, calm ? 0 : 90]);
  const slower = useTransform(scrollYProgress, [0, 1], [0, calm ? 0 : 50]);
  const slowest = useTransform(scrollYProgress, [0, 1], [0, calm ? 0 : 150]);
  const { far, mid, sun } = useMemo(
    () => ({ far: landPath(skyline(`${seed}far`, 4, 0.3), 1200, 300), mid: landPath(skyline(`${seed}mid`, 6, 0.2), 1200, 240), sun: 62 + dice(`${seed}sun`)() * 20 }),
    [seed],
  );
  return (
    <div className={cn("relative isolate overflow-hidden", className)} ref={ref}>
      {cover ? (
        <div aria-hidden className="absolute inset-0 -z-10">
          <motion.div className="absolute inset-x-0 -top-10 bottom-0" style={{ y: slower }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- resized before it was uploaded */}
            <img alt="" className="size-full object-cover" src={cover} />
          </motion.div>
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(18_21_19/0.62),rgb(18_21_19/0.42)_55%,rgb(18_21_19/0.1))]" />
        </div>
      ) : (
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,#f0dcb8_0%,#f3e6cc_45%,#f5ecd9_100%)]">
          <motion.div className="absolute aspect-square w-[clamp(120px,19vw,250px)] -translate-x-1/2 rounded-full bg-[#dc8b52]" initial={still ? false : { opacity: 0, scale: 0.86 }} animate={{ opacity: 1, scale: 1 }} style={{ left: `${sun}%`, bottom: "26%", y: slowest }} transition={{ duration: 1.1, ease: EASE_OUT }} />
          <Range color={FAR} delay={0.05} d={far} height="58%" still={still} viewH={300} y={slow} />
          <Range color={MID} delay={0.12} d={mid} height="42%" still={still} viewH={240} y={slower} />
        </div>
      )}
      {children}
      {front}
    </div>
  );
}

function Range({ d, color, height, viewH, y, delay, still }: { d: string; color: string; height: string; viewH: number; y: ReturnType<typeof useTransform<number, number>>; delay: number; still: boolean }) {
  return (
    <motion.div className="absolute inset-x-0 bottom-0" style={{ height, y }}>
      <motion.svg animate={{ y: 0 }} className="-ml-[70%] block h-full w-[240%] max-w-none sm:ml-0 sm:w-full" initial={still ? false : { y: "38%" }} preserveAspectRatio="none" transition={{ duration: 1.1, delay, ease: EASE_OUT }} viewBox={`0 0 1200 ${viewH}`}>
        <path d={d} fill={color} />
      </motion.svg>
    </motion.div>
  );
}

/** A front range for pages without a club's own numbers to draw. */
export function Foreground({ seed, className, color = NEAR }: { seed: string; className?: string; color?: string }) {
  const d = useMemo(() => landPath(skyline(`${seed}front`, 5, 0.25), 1200, 160), [seed]);
  return (
    <svg aria-hidden className={cn("-ml-[35%] block h-24 w-[170%] max-w-none sm:ml-0 sm:h-36 sm:w-full", className)} preserveAspectRatio="none" viewBox="0 0 1200 160">
      <path d={d} fill={color} />
    </svg>
  );
}

/** The same picture, small and still, for a card. */
export function MiniPoster({ seed, cover, className }: { seed: string; cover?: string | null; className?: string }) {
  const { far, mid, near, sun } = useMemo(
    () => ({ far: landPath(skyline(`${seed}far`, 3, 0.3), 400, 90), mid: landPath(skyline(`${seed}mid`, 4, 0.2), 400, 70), near: landPath(skyline(`${seed}near`, 5, 0.2), 400, 46), sun: 60 + dice(`${seed}sun`)() * 24 }),
    [seed],
  );
  return (
    <div aria-hidden className={cn("relative overflow-hidden bg-[linear-gradient(180deg,#f0dcb8,#f5ecd9)]", className)}>
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element -- resized before it was uploaded
        <img alt="" className="size-full object-cover" loading="lazy" src={cover} />
      ) : (
        <svg className="block size-full" preserveAspectRatio="xMidYMax slice" viewBox="0 0 400 180">
          <circle cx={sun * 4} cy="80" fill="#dc8b52" r="34" />
          <path d={far} fill={FAR} transform="translate(0 90)" />
          <path d={mid} fill={MID} transform="translate(0 110)" />
          <path d={near} fill="#1d4630" transform="translate(0 134)" />
        </svg>
      )}
    </div>
  );
}
