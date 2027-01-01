"use client";

import { useId } from "react";

import { cn } from "@/lib/utils";

import { pine } from "./poster";
import { dice, landPath, skyline } from "./seed";

const THREADS = [
  { sky: "#f0c98b", sun: "#d2693a", far: "#8a5a3c", near: "#1d4630", rim: "#1d4630", ink: "#f5f1e8" },
  { sky: "#bcd3d6", sun: "#f5e7c4", far: "#5d8a94", near: "#24505c", rim: "#17363f", ink: "#f5f1e8" },
  { sky: "#e9b48a", sun: "#f6e3bb", far: "#a5532f", near: "#5b2b1b", rim: "#5b2b1b", ink: "#f8e9cf" },
  { sky: "#dfe0bd", sun: "#dc9a3c", far: "#7f9663", near: "#2f5a3a", rim: "#94552a", ink: "#fbf3e0" },
  { sky: "#2c4560", sun: "#f3e2b4", far: "#587796", near: "#14273a", rim: "#c99a2e", ink: "#14273a" },
];
const OUTLINES = [
  "M100 6A94 94 0 1 1 99.9 6Z",
  "M100 6 188 34V108C188 154 146 182 100 196C54 182 12 154 12 108V34Z",
  "M100 5 184 52V148L100 195L16 148V52Z",
  "M34 12H166A22 22 0 0 1 188 34V166A22 22 0 0 1 166 188H34A22 22 0 0 1 12 166V34A22 22 0 0 1 34 12Z",
];

/** A sewn patch for one club hike. The same hike always gets the same patch. */
export function Patch({ seed, line, className }: { seed: string; line: string; className?: string }) {
  const id = useId();
  const roll = dice(`${seed}patch`);
  const c = THREADS[Math.floor(roll() * THREADS.length)]!;
  const outline = OUTLINES[Math.floor(roll() * OUTLINES.length)]!;
  const sun = 58 + roll() * 84;
  const far = landPath(skyline(`${seed}a`, 3, 0.35), 200, 80, 130);
  const near = landPath(skyline(`${seed}b`, 2 + Math.floor(roll() * 2), 0.2), 200, 62, 120);
  const trees = Array.from({ length: 4 }, (_, i) => ({ x: (i < 2 ? 42 : 116) + i * 14 + roll() * 6, h: 22 + roll() * 16 }));
  return (
    <svg aria-hidden className={cn("block", className)} viewBox="0 0 200 200">
      <defs>
        <clipPath id={`${id}c`}>
          <path d={outline} />
        </clipPath>
        {/* Threads: fine slanted light and dark lines over the flat colors. */}
        <pattern height="3" id={`${id}t`} patternTransform="rotate(32)" patternUnits="userSpaceOnUse" width="3">
          <path d="M0 .6H3" stroke="#fff" strokeOpacity=".2" strokeWidth=".8" />
          <path d="M0 2.1H3" stroke="#000" strokeOpacity=".13" strokeWidth=".8" />
        </pattern>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect fill={c.sky} height="200" width="200" />
        <circle cx={sun} cy="72" fill={c.sun} r="25" />
        <path d={far} fill={c.far} transform="translate(0 56)" />
        <path d={near} fill={c.near} transform="translate(0 94)" />
        {trees.map((t, i) => (
          <path d={pine(t.x, 152, t.h)} fill={c.rim} key={i} />
        ))}
        <rect fill={c.rim} height="60" width="200" y="146" />
        <rect fill={`url(#${id}t)`} height="200" width="200" />
      </g>
      <text fill={c.ink} fontFamily="var(--font-poster)" fontSize="19" letterSpacing=".6" textAnchor="middle" x="100" y="169">
        {line}
      </text>
      <path d={outline} fill="none" stroke={c.rim} strokeWidth="8" />
      <path d={outline} fill="none" stroke="#fff" strokeDasharray="1.6 2.6" strokeOpacity=".3" strokeWidth="7" />
    </svg>
  );
}
