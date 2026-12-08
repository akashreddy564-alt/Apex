"use client";

import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll } from "motion/react";
import { useEffect, useState } from "react";

import { APP_STORE_URL } from "@/lib/appStore";

import { AppleMark } from "./icons";
import { sfx } from "./sound";

/**
 * Phones only: once you scroll past the hero, a Download bar rides the bottom
 * of the screen (the top nav hides on the way down). It steps aside for the
 * closing Download section, which has its own button.
 */
export function MobileCta() {
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();
  const [past, setPast] = useState(false);
  const [closing, setClosing] = useState(false);

  useMotionValueEvent(scrollY, "change", (y) => setPast(y > window.innerHeight * 0.8));

  useEffect(() => {
    const target = document.getElementById("download");
    if (!target) return;
    const io = new IntersectionObserver(([entry]) => setClosing(Boolean(entry?.isIntersecting)), { threshold: 0.15 });
    io.observe(target);
    return () => io.disconnect();
  }, []);

  const show = past && !closing;
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          animate={{ y: 0, opacity: 1 }}
          className="fixed inset-x-0 bottom-0 z-50 px-4 pb-[max(14px,env(safe-area-inset-bottom))] md:hidden"
          exit={{ y: 90, opacity: 0 }}
          initial={reduce ? { opacity: 0 } : { y: 90, opacity: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 38 }}
        >
          <a
            className="press flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-ink font-semibold text-[15px] text-paper shadow-[0_18px_40px_-14px_rgba(28,33,30,0.55)]"
            href={APP_STORE_URL}
            onClick={() => sfx("press")}
          >
            <AppleMark className="size-[18px]" />
            Download Apex, free on iPhone
          </a>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
