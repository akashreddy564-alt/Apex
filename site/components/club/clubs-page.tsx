import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { Closed, Door } from "@/components/account/door";
import { Page } from "@/components/account/shell";
import { buttonClass } from "@/lib/look";
import { ROLES, type MyClubs } from "@/lib/club";
import { read, who } from "@/lib/server/apex";

import { OpenClubAgain, RequestRow } from "./clubs-bits";
import { Offer } from "./home-bits";
import { Foreground, MiniPoster, Poster } from "./parts/poster";

export async function Clubs() {
  const me = await who();
  if (me.state === "closed")
    return (
      <Page title="Hiking clubs">
        <Closed />
      </Page>
    );
  if (me.state === "out") return <Welcome />;
  return <Door here="/clubs">{() => <Mine />}</Door>;
}

/** Before signing in. It says what this is and isn't, and nothing about any real club. */
function Welcome() {
  return (
    <div className="mx-auto max-w-6xl px-5 pt-8 sm:px-8 sm:pt-14">
      <div className="grid items-center gap-9 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <div>
          <h1 className="font-display font-extrabold text-[clamp(2.4rem,8.5vw,4.5rem)] leading-[0.96] tracking-[-0.045em] [text-wrap:balance]">Your club’s hikes, remembered</h1>
          <p className="mt-5 max-w-[46ch] text-[1.1rem] leading-relaxed">The routes your leaders trust, the next outing, and what members thought of the last one. In one private place, on any phone or computer.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link className={buttonClass("main", "min-h-12 px-6 text-[16px]")} href="/clubs/join">
              I have an invite link
            </Link>
            <Link className={buttonClass("plain", "min-h-12 px-6 text-[16px]")} href="/clubs/new">
              Start a club
            </Link>
          </div>
        </div>
        <Poster className="h-60 w-full overflow-hidden rounded-[28px] sm:h-[27rem]" front={<Foreground className="absolute inset-x-0 bottom-0 h-1/3" seed="hikeapex clubs" />} seed="hikeapex clubs" />
      </div>
      <dl className="mt-16 grid gap-x-14 gap-y-8 border-line border-t pt-10 sm:grid-cols-3">
        {[
          ["Find the right hike", "Search by distance, climb, terrain and how fast the group walks. Effort is an estimate, and says so."],
          ["Say how it went", "Three taps after an outing. Members see totals once five people have answered, never names."],
          ["Nothing public", "No club pages to browse, no leaderboards of members. People ask to join, and someone you trust says yes."],
        ].map(([t, d]) => (
          <div key={t}>
            <dt className="font-display font-bold text-[1.3rem] tracking-[-0.02em]">{t}</dt>
            <dd className="mt-1.5 text-[16px] text-muted-ink leading-relaxed">{d}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-10 max-w-[64ch] text-[15.5px] text-muted-ink leading-relaxed">Apex doesn’t replace your club’s signup, waiver, waitlist, calendar or emergency plans. It links to them.</p>
    </div>
  );
}

async function Mine() {
  const mine = await read<MyClubs | null>("my_clubs");
  if (!mine)
    return (
      <Page title="Your clubs">
        <Closed />
      </Page>
    );
  const offers = mine.clubs.filter((c) => c.offered);
  const empty = !mine.clubs.length && !mine.requests.length && !mine.closed.length;
  return (
    <Page intro={empty ? "You’re not in a club yet. If someone sent you an invite link, open it or paste it in. If you run the hikes, start one." : undefined} title="Your clubs">
      <div className="space-y-10">
        {offers.map((c) => (
          <Offer club={c.id} key={c.id} name={c.name} />
        ))}
        {mine.clubs.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mine.clubs.map((c) => (
              <li className="group relative overflow-hidden rounded-[24px] bg-white ring-1 ring-line transition-shadow hover:shadow-[0_10px_30px_-14px_rgb(28_33_30/0.35)]" key={c.id}>
                <MiniPoster className="h-28" seed={c.id} />
                <div className="p-5">
                  <h2 className="break-words font-display font-bold text-[1.35rem] leading-tight tracking-[-0.02em]">
                    <Link className="after:absolute after:inset-0" href={`/clubs/${c.slug}`}>
                      {c.name}
                    </Link>
                  </h2>
                  <p className="mt-1 flex items-center justify-between gap-3 text-[15px] text-muted-ink">
                    <span className="min-w-0 break-words">{[c.region, c.role !== "member" && ROLES[c.role]].filter(Boolean).join(", ") || "Member"}</span>
                    <ArrowRight aria-hidden className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </p>
                  {c.waiting > 0 && <p className="mt-2 font-semibold text-[15px] text-climb">{c.waiting} waiting to join</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
        {mine.requests.length > 0 && (
          <section aria-labelledby="asked">
            <h2 className="font-display font-bold text-[1.4rem] tracking-[-0.02em]" id="asked">
              You asked to join
            </h2>
            <p className="mt-1 max-w-[60ch] text-[15px] text-muted-ink leading-relaxed">A club’s name stays hidden until someone there says yes. They may ask for your code.</p>
            <ul className="mt-3 max-w-2xl divide-y divide-line border-line border-y">
              {mine.requests.map((r) => (
                <RequestRow key={r.ref} r={r} />
              ))}
            </ul>
          </section>
        )}
        {mine.closed.length > 0 && (
          <section aria-labelledby="closed">
            <h2 className="font-display font-bold text-[1.4rem] tracking-[-0.02em]" id="closed">
              Clubs you closed
            </h2>
            <ul className="mt-3 max-w-2xl divide-y divide-line border-line border-y">
              {mine.closed.map((c) => (
                <OpenClubAgain c={c} key={c.id} />
              ))}
            </ul>
          </section>
        )}
        <div className="flex flex-wrap gap-3">
          <Link className={buttonClass(empty ? "main" : "plain")} href="/clubs/join">
            Use an invite link
          </Link>
          <Link className={buttonClass("plain")} href="/clubs/new">
            Start a club
          </Link>
        </div>
      </div>
    </Page>
  );
}
