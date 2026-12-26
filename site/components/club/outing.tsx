"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { Bones, Button, buttonClass, Face, Notice } from "@/components/account/ui";
import { countStep } from "@/lib/count";
import { confirmOuting, outing, type Outing } from "@/lib/outings";
import { useAccount } from "@/lib/session";
import { plain } from "@/lib/supabase";
import { climb, distance, plural, shortDate, useUnits, type Units } from "@/lib/units";
import { useLoad } from "@/lib/useLoad";

import { Join } from "./join";
import { celebrate } from "./parts/bits";
import { Patch } from "./parts/patch";
import { Tear, Ticket } from "./parts/ticket";

export function outingFacts(o: Pick<Outing, "trail" | "title" | "region" | "km" | "gain_m">, units: Units) {
  return [o.trail !== o.title && o.trail, o.region, o.km !== null && distance(o.km, units).replace(" ", "\u00a0"), !!o.gain_m && `${climb(o.gain_m, units)} up`.replaceAll(" ", "\u00a0")].filter(Boolean).join(", ");
}

const longDate = (day: string) => {
  const d = new Date(`${day}T12:00:00`);
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
};

/** Where a club hike's link lands: say you were there, and join first if you need to. */
export function ConfirmPage({ code }: { code: string | null }) {
  const { state, session } = useAccount();
  const who = state === "loading" ? null : (session?.user.id ?? "visitor");
  const load = useLoad(code && who && `${who}:${code}`, () => outing(code!));
  if (code && (load.loading || who === null || load.stale)) return <Bones />;
  if (load.error && !load.data)
    return (
      <Notice action={<Button look="plain" onClick={load.reload}>Try again</Button>} tone="bad">
        {load.error}
      </Notice>
    );
  if (!load.data)
    return (
      <>
        <h1 className="font-display font-extrabold text-[clamp(2.2rem,8vw,3.4rem)] leading-[0.98] tracking-[-0.035em]">This hike’s link is off</h1>
        <p className="mt-4 max-w-[46ch] text-[1.06rem] text-muted-ink leading-relaxed">Links work for 30 days, or until a leader closes the hike. If you’re in the club already, sign in to see it. Otherwise ask a leader to open it again.</p>
        <Link className={buttonClass("plain", "mt-6")} href="/clubs">
          Go to clubs
        </Link>
      </>
    );
  return <Loaded code={code!} hike={load.data} key={who} reload={load.reload} />;
}

function Loaded({ hike, code, reload }: { hike: Outing; code: string; reload: () => void }) {
  const units = useUnits();
  const facts = outingFacts(hike, units);
  useEffect(() => {
    if (!hike.member) countStep("opened");
  }, [hike.member]);
  // Saying so happens far down the page, so bring the patch back into view as it gets its colors.
  const was = useRef(hike.there);
  useEffect(() => {
    if (hike.there && !was.current) {
      const patch = document.querySelector("[data-patch]");
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
      const later = window.setTimeout(() => void celebrate(patch), 450);
      was.current = true;
      return () => window.clearTimeout(later);
    }
    was.current = hike.there;
  }, [hike.there]);
  const badge = (
    <motion.div animate={hike.there ? { filter: "grayscale(0) opacity(1)", rotate: 0, scale: 1 } : { filter: "grayscale(0.85) opacity(0.82)", rotate: -7, scale: 0.94 }} data-patch initial={false} transition={{ type: "spring", duration: 0.8, bounce: 0.35 }}>
      <Patch className="w-40 drop-shadow-[0_10px_16px_rgb(28_33_30/0.3)] sm:w-48" line={shortDate(hike.hiked_on).split(",")[0]!.toUpperCase()} seed={hike.id} />
    </motion.div>
  );
  return (
    <Ticket badge={badge} seed={hike.club.slug}>
      <div className="text-center">
      <h1 className="break-words font-display font-extrabold text-[clamp(2rem,7vw,3rem)] leading-[0.97] tracking-[-0.035em]">
        {hike.there ? hike.title : `Were you on ${hike.title}?`}
      </h1>
      <p className="mt-4 text-[1.06rem] leading-relaxed">
        A hike with{" "}
        {hike.member ? (
          <Link className="font-semibold underline underline-offset-4" href={`/clubs/${hike.club.slug}`}>
            {hike.club.name}
          </Link>
        ) : (
          <span className="font-semibold">{hike.club.name}</span>
        )}{" "}
        on {longDate(hike.hiked_on)}.
      </p>
      {facts && <p className="mt-1 text-[1.06rem] text-muted-ink leading-relaxed">{facts}</p>}
      </div>
      <Tear />
      <div>
        {hike.member ? (
          <Answer hike={hike} reload={reload} />
        ) : (
          <>
            <p className="mb-7 max-w-[56ch] leading-relaxed">Say you were there and it goes in your hikes. No app or recording needed. You’ll join {hike.club.name} too.</p>
            <Join
            action="Join and say I was there"
            code={code}
            name={hike.club.name}
            onJoined={async () => {
              // Joined either way; if this part fails, the next screen has the button.
              await confirmOuting(hike.id, true).catch(() => undefined);
              reload();
            }}
            slug={hike.club.slug}
            why="Sign in to say you were there"
          />
          </>
        )}
      </div>
    </Ticket>
  );
}

function Answer({ hike, reload }: { hike: Outing; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function say(there: boolean) {
    setBusy(true);
    setError(null);
    try {
      await confirmOuting(hike.id, there);
      reload();
    } catch (e) {
      setError(plain(e));
    }
    setBusy(false);
  }
  const share = (
    <Link className="font-medium underline underline-offset-4" href={`/settings#${hike.club.slug}`}>
      Change what you share
    </Link>
  );
  const counts = hike.own_hike
    ? "Your own hike from that day is already in the club’s totals, with the distance you measured. This won’t count it twice."
    : hike.share === "off"
      ? "You share nothing with this club, so you’re only part of how many came."
      : `It adds one hike to the club’s totals${hike.share === "quiet" ? ", in months when at least three people sharing without their name recorded or imported a hike" : ""}. Distance and climb only come from hikes people measured themselves.`;
  return (
    <div className="space-y-5">
      {hike.there && (
        <Notice tone="good">
          <span className="font-semibold">You’re counted.</span> {counts}
        </Notice>
      )}
      {!hike.there && !hike.open && <Notice>This hike is closed. Ask a club leader to open it again if you were there.</Notice>}
      {!hike.there && hike.open && (
        <>
          <p className="max-w-[56ch] leading-relaxed">{counts}</p>
          <p className="max-w-[56ch] text-muted-ink leading-relaxed">
            {hike.share === "named" ? "Members see your name on this hike right away." : "Your name isn’t shown, though people who were there may guess."} {share}
          </p>
        </>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
      {!hike.there && hike.open && (
        <Button busy={busy} className="min-h-14 w-full text-[18px]" onClick={() => say(true)}>
          {busy ? "One moment…" : "I was there"}
        </Button>
      )}
      <People hike={hike} />
      {hike.there && (
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Link className={buttonClass()} href={`/clubs/${hike.club.slug}`}>
            See the club
          </Link>
          <Link className={buttonClass("plain")} href="/dashboard">
            My hikes
          </Link>
          <Button busy={busy} look="plain" onClick={() => say(false)}>
            I wasn’t there
          </Button>
        </div>
      )}
      {hike.there && hike.share !== "named" && <p className="text-[15px] text-muted-ink">Your name isn’t shown. {share}</p>}
    </div>
  );
}

function People({ hike }: { hike: Outing }) {
  const names = hike.names ?? [];
  const came = hike.came ?? 0;
  if (!came) return null;
  const rest = came - names.length;
  return (
    <section>
      <h2 className="font-display font-bold text-[1.3rem] tracking-[-0.02em]">{plural(came, "person", "people")} came</h2>
      {names.length > 0 && (
        <ul className="mt-3 grid gap-x-10 border-line border-t sm:grid-cols-2">
          {names.map((n) => (
            <li className="flex items-center gap-3 border-line border-b py-2.5" key={n.username}>
              <Face className="size-9 text-[13px]" name={n.display_name} path={n.avatar_path} />
              <span className="min-w-0 truncate font-medium">{n.display_name}</span>
            </li>
          ))}
        </ul>
      )}
      {rest > 0 && <p className="mt-3 text-[15px] text-muted-ink">{names.length ? `And ${plural(rest, "person", "people")} whose name isn’t shown.` : "No names are shown."}</p>}
    </section>
  );
}
