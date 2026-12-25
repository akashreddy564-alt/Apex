"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";

import { RouteLine } from "@/components/georgia/RouteLine";
import { YourList } from "@/components/georgia/YourList";
import { Standings } from "@/components/georgia/Standings";
import { GEORGIA, HIKE } from "@/lib/georgia";
import { fetchResults, sendList, type Results } from "@/lib/georgiaApi";
import { answer, decodeList, encodeList, pair, progress, startDuel, type Answer, type Duel } from "@/lib/georgiaRank";

type View =
  | { at: "pick" }
  | { at: "duel"; states: Duel[] }
  | { at: "list"; ranked: string[]; rest: string[]; shared: boolean }
  | { at: "standings" };

const SAVED = "apex-georgia";
const EASE = [0.23, 1, 0.32, 1] as const;

function newToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

const ids = (slugs: string[]) => slugs.flatMap((slug) => HIKE.get(slug)?.id ?? []);

interface Saved {
  ranked: string[];
  rest: string[];
  /** Null when the list came in the address: it may be a friend's, so it's shown but never sent as yours. */
  token: string | null;
}

/** The last list made in this browser, or the one in this page's address. */
function savedList(): Saved | null {
  const inAddress = new URLSearchParams(window.location.hash.slice(1)).get("l");
  const linked = inAddress ? decodeList(inAddress, HIKE) : null;
  let mine: Saved | null = null;
  try {
    const params = new URLSearchParams(window.localStorage.getItem(SAVED) ?? "");
    const list = decodeList(params.get("l") ?? "", HIKE);
    const token = params.get("t") ?? "";
    if (list && /^[0-9a-f]{32}$/.test(token)) mine = { ...list, token };
  } catch {
    // No storage: the address still has the list.
  }
  if (!linked) return mine;
  const same = mine !== null && encodeList(mine.ranked, mine.rest) === encodeList(linked.ranked, linked.rest);
  return same ? mine : { ...linked, token: null };
}

/** hikeapex.com/georgia: tick what you've hiked, settle the match-ups, get your list. */
export function GeorgiaRanker() {
  const reduce = useReducedMotion();
  const [view, setView] = useState<View>({ at: "pick" });
  const [done, setDone] = useState<string[]>([]);
  const [token, setToken] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  // Which link brought them: hikeapex.com/georgia?s=ig.
  const source = useRef<string | null>(null);

  const finish = useCallback((ranked: string[], rest: string[], key: string) => {
    const list = `l=${encodeList(ranked, rest)}`;
    // In the address too, so a browser that forgets everything else still has the list. Never the
    // token: whoever has it can change this vote, and people share the address.
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${list}`);
    try {
      window.localStorage.setItem(SAVED, `${list}&t=${key}`);
    } catch {
      // Private browsing: the address still has it.
    }
    setToken(key);
    setDone([...ranked, ...rest]);
    setView({ at: "list", ranked, rest, shared: false });
    window.scrollTo(0, 0);
    // Sent again on every visit, so a list made with no signal still counts. Same token, one vote.
    void sendList(key, ids(ranked), ids(rest), source.current).then(async () => setResults(await fetchResults()));
  }, []);

  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("s") ?? "";
    source.current = /^[a-z0-9-]{1,20}$/.test(s) ? s : null;
    // After the first paint: the page itself is the same for everyone.
    const timer = window.setTimeout(() => {
      const saved = savedList();
      if (saved?.token) {
        finish(saved.ranked, saved.rest, saved.token);
        return;
      }
      if (saved) setView({ at: "list", ranked: saved.ranked, rest: saved.rest, shared: true });
      void fetchResults().then(setResults);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [finish]);

  const toggle = (slug: string) => setDone((now) => (now.includes(slug) ? now.filter((s) => s !== slug) : [...now, slug]));

  const start = () => {
    setView({ at: "duel", states: [startDuel(done)] });
    window.scrollTo(0, 0);
  };

  const pickAgain = () => {
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    setView({ at: "pick" });
    window.scrollTo(0, 0);
  };

  if (view.at === "duel") {
    const state = view.states[view.states.length - 1]!;
    const reply = (a: Answer) => {
      const next = answer(state, a);
      if (pair(next)) setView({ at: "duel", states: [...view.states, next] });
      else finish(next.ranked, next.rest, token || newToken());
    };
    return (
      <DuelView
        // A fresh one for every question, so the last answer never shows on it.
        key={view.states.length}
        onAnswer={reply}
        onBack={() => (view.states.length > 1 ? setView({ at: "duel", states: view.states.slice(0, -1) }) : pickAgain())}
        state={state}
      />
    );
  }

  if (view.at === "list") {
    return <YourList onChange={pickAgain} ranked={view.ranked} rest={view.rest} results={results} shared={view.shared} token={token} />;
  }

  if (view.at === "standings") {
    return (
      <div>
        <h1 className="font-display font-extrabold text-[clamp(2rem,9vw,3rem)] leading-[1] tracking-[-0.035em]">Georgia’s ranking</h1>
        <Standings mine={[]} results={results} />
        <button className="press mt-8 flex h-14 w-full items-center justify-center rounded-full bg-ink font-semibold text-[17px] text-paper" onClick={pickAgain} type="button">
          Rank the ones I’ve done
        </button>
      </div>
    );
  }

  const n = done.length;
  return (
    <div className="pb-28">
      <h1 className="font-display font-extrabold text-[clamp(2.4rem,11vw,3.6rem)] leading-[0.98] tracking-[-0.035em] [text-wrap:balance]">
        What’s the best hike in Georgia?
      </h1>
      <p className="mt-4 max-w-[34ch] text-[1.06rem] text-muted-ink leading-relaxed">Tap the ones you’ve done. Then settle it, two at a time.</p>

      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {GEORGIA.map((hike) => {
          const on = done.includes(hike.slug);
          return (
            <li key={hike.slug}>
              <button
                aria-pressed={on}
                className={`press relative flex h-full w-full flex-col rounded-2xl border p-3 text-left ${on ? "border-ink bg-ink text-paper" : "border-line bg-white text-ink"}`}
                onClick={() => toggle(hike.slug)}
                type="button"
              >
                <RouteLine className={`h-20 w-full ${on ? "text-[#e0a676]" : "text-climb"}`} draw={on} route={hike.route} />
                <span className="mt-2 font-display font-bold text-[1.02rem] leading-tight tracking-[-0.015em]">{hike.name}</span>
                <span className={`mt-0.5 text-[13px] ${on ? "text-paper/70" : "text-muted-ink"}`}>{hike.place}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {n === 0 ? (
        <button className="mx-auto mt-6 flex h-11 items-center text-[15px] text-muted-ink underline underline-offset-4" onClick={() => setView({ at: "standings" })} type="button">
          Haven’t done any? See Georgia’s ranking
        </button>
      ) : null}

      <AnimatePresence>
        {n > 0 ? (
          <motion.div
            animate={{ y: 0, opacity: 1 }}
            className="fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-65% from-paper to-transparent px-5 pt-8 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
            exit={{ y: reduce ? 0 : 40, opacity: 0 }}
            initial={{ y: reduce ? 0 : 40, opacity: 0 }}
            transition={{ duration: 0.22, ease: EASE }}
          >
            <button
              className="press mx-auto flex h-14 w-full max-w-xl items-center justify-center rounded-full bg-ink font-semibold text-[17px] text-paper tabular-nums disabled:bg-raised disabled:text-muted-ink"
              disabled={n < 2}
              onClick={start}
              type="button"
            >
              {n < 2 ? "Pick one more" : `Rank my ${n} hikes`}
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function DuelView({ state, onAnswer, onBack }: { state: Duel; onAnswer: (a: Answer) => void; onBack: () => void }) {
  const reduce = useReducedMotion();
  const [picked, setPicked] = useState<Answer | null>(null);
  const timer = useRef<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    return () => window.clearTimeout(timer.current ?? undefined);
  }, []);
  const now = pair(state);
  if (!now) return null;

  const choose = (a: Answer) => {
    if (picked) return;
    setPicked(a);
    // Long enough to see which one won.
    timer.current = window.setTimeout(() => onAnswer(a), reduce ? 120 : 260);
  };
  const cards: { slug: string; a: Answer }[] = [
    { slug: now.challenger, a: "new" },
    { slug: now.opponent, a: "old" },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-center gap-4">
        <button className="flex h-11 items-center text-[15px] text-muted-ink" onClick={onBack} type="button">
          Back
        </button>
        <div aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised">
          <div className="h-full origin-left bg-climb transition-transform duration-300 ease-out" style={{ transform: `scaleX(${progress(state)})` }} />
        </div>
      </div>
      <h1 className="mt-3 font-display font-extrabold text-[clamp(1.9rem,8.4vw,2.8rem)] leading-none tracking-[-0.035em] outline-none" ref={heading} tabIndex={-1}>
        Which was better?
      </h1>

      <div className="mt-5 flex flex-col gap-3">
        {cards.map(({ slug, a }, i) => {
          const hike = HIKE.get(slug)!;
          const won = picked === a;
          const lost = picked !== null && picked !== "same" && !won;
          return (
            <motion.button
              animate={{ opacity: lost ? 0.35 : 1, y: 0, scale: lost ? 0.98 : 1 }}
              className={`relative flex h-[clamp(9.5rem,30svh,17rem)] flex-col overflow-hidden rounded-3xl border p-5 text-left transition-colors duration-150 ${won ? "border-ink bg-ink text-paper" : "border-line bg-white text-ink"}`}
              initial={reduce ? false : { opacity: 0, y: 14 }}
              key={slug}
              onClick={() => choose(a)}
              transition={{ duration: 0.24, ease: EASE, delay: picked ? 0 : i * 0.05 }}
              type="button"
            >
              <RouteLine className={`h-0 w-full flex-1 ${won ? "text-[#e0a676]" : "text-climb"}`} draw route={hike.route} />
              <span className="mt-3 font-display font-extrabold text-[clamp(1.6rem,7.4vw,2.3rem)] leading-none tracking-[-0.03em]">{hike.name}</span>
              <span className={`mt-1.5 text-[15px] ${won ? "text-paper/70" : "text-muted-ink"}`}>{hike.place}</span>
            </motion.button>
          );
        })}
      </div>
      <button className="mx-auto mt-3 flex h-11 items-center px-4 text-[15px] text-muted-ink underline underline-offset-4" onClick={() => choose("same")} type="button">
        Too close to call
      </button>
    </div>
  );
}
