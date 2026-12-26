"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { buttonClass } from "@/components/account/ui";
import { Tilt } from "@/components/motion-primitives/tilt";
import { climb, useUnits } from "@/lib/units";
import { cn } from "@/lib/utils";

import { Ascent } from "./parts/ascent";
import { CARD, HEAD, Rise } from "./parts/bits";
import { Patch } from "./parts/patch";
import { Podium } from "./parts/podium";
import { Foreground, Pines, Poster } from "./parts/poster";
import { Signs } from "./parts/signs";

// All made up, and the page says so.
const PEOPLE = [
  { id: "a", name: "Hiker A", place: 1, part: 1, m: 3120 },
  { id: "b", name: "Hiker B", place: 2, part: 0.79, m: 2465 },
  { id: "c", name: "Hiker C", place: 3, part: 0.6, m: 1870 },
];
const TRAILS = [
  { id: "1", place: 1, name: "Sample Bald", region: "", score: "9.6" },
  { id: "2", place: 2, name: "Sample Creek Falls", region: "", score: "9.1" },
  { id: "3", place: 3, name: "Sample Ridge Loop", region: "", score: "8.7" },
];
const PATCHES = [
  { seed: "hike28", line: "MAR 14", lean: "-rotate-6" },
  { seed: "hike20", line: "APR 11", lean: "rotate-3 translate-y-5" },
  { seed: "hike12", line: "MAY 2", lean: "-rotate-2" },
  { seed: "hike3", line: "JUN 20", lean: "rotate-6 translate-y-4" },
];
const STEPS = [
  ["Join in a browser", "Open the club’s link on any phone or computer. No app to install."],
  ["Bring the hikes you have", "Import the files you can already download from AllTrails, Garmin, Gaia, HiiKER and Strava, one or hundreds at a time."],
  ["Share as much as you like", "With your name, without it, or nothing. The club never sees your routes or where you started."],
] as const;

/** `/clubs` for someone who isn't signed in: what a club gets, shown with the real pieces. */
export function Welcome({ code }: { code: ReactNode }) {
  const units = useUnits();
  return (
    <>
      <Poster
        front={
          <div className="relative">
            <Foreground className="-mb-px" color="#1d4630" seed="welcome" />
            <Pines className="pointer-events-none absolute -bottom-px left-0 h-20 text-[#12301f] sm:h-28" count={12} seed="welcome" />
          </div>
        }
        seed="clubs"
      >
        <div className="mx-auto w-full max-w-6xl px-5 pt-12 pb-28 sm:px-8 sm:pt-20 sm:pb-36">
          <h1 className="max-w-[11ch] font-display font-extrabold text-[clamp(3rem,10vw,6.6rem)] leading-[0.87] tracking-[-0.05em]">Your club’s hikes, in one place</h1>
          <p className="mt-6 max-w-[44ch] text-[1.12rem] leading-relaxed [text-wrap:pretty]">Everyone keeps tracking however they like. Apex adds it up: what the club climbed, who’s been out, and which trails you all come back to.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link className={buttonClass()} href="/clubs/create">
              Start a club
            </Link>
            <Link className={buttonClass("plain", "border-transparent bg-white/85 hover:bg-white")} href="/sign-in?next=/clubs">
              Sign in
            </Link>
          </div>
        </div>
      </Poster>

      <section className="bg-forest text-paper">
        <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-10 px-5 pt-10 pb-16 sm:px-8 sm:pb-24 lg:grid-cols-[1fr_1.2fr] lg:items-end">
          <div>
            <h2 className={HEAD}>See how high you’ve climbed together</h2>
            <p className="mt-4 max-w-[44ch] text-[1.05rem] text-paper/85 leading-relaxed">Every hike adds to the club’s total, whichever app recorded it. A few good weekends will get you up a real mountain.</p>
            <p className="mt-4 text-[15px] text-paper/85">The numbers and names on this page are made up.</p>
          </div>
          <Ascent total={6420} who="a made-up club" />
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <section className="mt-16 grid items-center gap-x-16 gap-y-8 sm:mt-28 lg:grid-cols-2">
          <div>
            <h2 className={HEAD}>A little friendly competition</h2>
            <p className="mt-4 max-w-[44ch] text-[1.05rem] text-muted-ink leading-relaxed">Rank by climb, distance, hikes or trails, for the week or the whole year. Only people who choose to share their name are on it.</p>
          </div>
          <div className={cn(CARD, "overflow-hidden bg-[linear-gradient(180deg,#f0dcb8,#f7eedd)] px-3 pt-8 sm:px-8")}>
            <Podium people={PEOPLE.map((p) => ({ ...p, value: climb(p.m, units) }))} />
          </div>
        </section>

        <section className="mt-16 sm:mt-28">
          <div className="max-w-2xl">
            <h2 className={HEAD}>A patch for every hike together</h2>
            <p className="mt-4 max-w-[52ch] text-[1.05rem] text-muted-ink leading-relaxed">A leader adds the hike, and everyone who came says so with one tap. It counts even for people who never record anything.</p>
          </div>
          <ul aria-hidden className="mt-9 grid grid-cols-2 gap-x-4 gap-y-8 pb-6 sm:grid-cols-4 sm:gap-x-8">
            {PATCHES.map((p) => (
              <li className={p.lean} key={p.seed}>
                <Tilt className="mx-auto max-w-52" rotationFactor={16} springOptions={{ stiffness: 220, damping: 20 }}>
                  <Patch className="w-full drop-shadow-[0_12px_16px_rgb(28_33_30/0.24)]" line={p.line} seed={p.seed} />
                </Tilt>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-16 grid items-center gap-x-16 gap-y-8 sm:mt-28 lg:grid-cols-[1.2fr_1fr]">
          <div className="lg:order-2">
            <h2 className={HEAD}>Know which trails are worth it</h2>
            <p className="mt-4 max-w-[44ch] text-[1.05rem] text-muted-ink leading-relaxed">Everyone’s rankings add up to the club’s own list, so picking next Saturday is easier. Nobody’s own ranking is shown.</p>
          </div>
          <Signs list={TRAILS} />
        </section>

        <section className="mt-16 sm:mt-28">
          <h2 className={HEAD}>How it works</h2>
          <ol className="mt-8 grid gap-x-10 gap-y-9 md:grid-cols-3">
            {STEPS.map(([t, d], i) => (
              <li key={t}>
                <span aria-hidden className="block font-display font-extrabold text-[3.4rem] text-climb leading-none tracking-[-0.05em]">{i + 1}</span>
                <h3 className="mt-3 font-display font-bold text-[1.35rem] leading-tight tracking-[-0.02em]">{t}</h3>
                <p className="mt-2 max-w-[42ch] text-muted-ink leading-relaxed">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        <Rise className={cn(CARD, "mt-16 grid gap-x-14 gap-y-6 p-6 sm:mt-28 sm:p-10 lg:grid-cols-2 lg:items-center")}>
          <div>
            <h2 className={HEAD}>Have an invite?</h2>
            <p className="mt-3 max-w-[40ch] text-muted-ink leading-relaxed">Paste the link your club sent you and you’re on your way in.</p>
          </div>
          {code}
        </Rise>
      </div>
    </>
  );
}
