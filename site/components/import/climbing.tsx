"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

const TRAIL = "M8 150C60 148 78 128 118 130S168 104 206 108 262 72 306 78 352 44 402 42 448 18 492 14";

/** Progress as a walk up a hill: the trail fills in behind whoever's climbing. */
export function Climbing({ share }: { share: number }) {
  const line = useRef<SVGPathElement>(null);
  const [at, setAt] = useState({ x: 8, y: 150 });
  useEffect(() => {
    const path = line.current;
    if (!path) return;
    const p = path.getPointAtLength(path.getTotalLength() * share);
    const next = requestAnimationFrame(() => setAt({ x: p.x, y: p.y }));
    return () => cancelAnimationFrame(next);
  }, [share]);
  const move = { type: "spring", duration: 0.6, bounce: 0 } as const;
  return (
    <svg aria-hidden className="block w-full overflow-visible" viewBox="0 0 500 170">
      <path className="fill-raised" d={`${TRAIL}L500 14V170H0V150Z`} />
      <path d={TRAIL} fill="none" ref={line} stroke="#8a877d" strokeDasharray="1 9" strokeLinecap="round" strokeWidth="4" />
      <motion.path animate={{ pathLength: share }} d={TRAIL} fill="none" initial={false} stroke="#94552a" strokeLinecap="round" strokeWidth="5" transition={move} />
      <motion.g animate={at} initial={false} transition={move}>
        <circle fill="#94552a" r="10" />
        <circle fill="#f5f1e8" r="4" />
      </motion.g>
      <path d="M492 14V-16l20 7-20 7" fill="#1d4630" stroke="#1d4630" strokeLinejoin="round" strokeWidth="2.5" />
    </svg>
  );
}
