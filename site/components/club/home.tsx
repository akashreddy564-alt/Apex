import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { Notice } from "@/components/account/ui";
import { CARD, HEAD, buttonClass } from "@/lib/look";
import { atLeast, type Home, type Outing, type Search } from "@/lib/club";
import { read } from "@/lib/server/apex";

import { MiniPoster } from "./parts/poster";
import { Day, LeaveClub, Offer, SearchLine, Sums } from "./home-bits";
import { Numbers, OpenInApex, Warning } from "./facts";

const host = (url: string) => URL.parse(url)?.hostname.replace(/^www\./, "") ?? "";

/** The club's own signup. Apex only points at it, and says where it goes. */
export function Signup({ url }: { url: string }) {
  return (
    <div>
      <a className={buttonClass("main", "w-full sm:w-auto")} href={url} rel="noopener noreferrer nofollow" target="_blank">
        Open official signup <ArrowUpRight aria-hidden className="size-4" />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
      <p className="mt-2 text-[14px] text-muted-ink leading-snug">
        Goes to <strong className="break-all font-semibold text-ink">{host(url)}</strong>. Apex doesn’t sign you up.
      </p>
    </div>
  );
}

function Next({ o, slug }: { o: Outing; slug: string }) {
  return (
    <article className={`${CARD} overflow-hidden`}>
      <MiniPoster className="h-28 sm:h-40" seed={o.route_id} />
      <div className="p-5 sm:p-7">
        <p className="font-semibold text-[15px] text-forest">
          <Day day={o.hike_on} />
        </p>
        <h3 className="mt-1 break-words font-display font-extrabold text-[clamp(1.6rem,5vw,2.2rem)] leading-[1.05] tracking-[-0.03em]">
          <Link className="underline-offset-4 hover:underline" href={`/clubs/${slug}/outings/${o.id}`}>
            {o.title}
          </Link>
        </h3>
        <p className="mt-1.5 text-[16px]">
          {o.route_name}
          {o.area && <span className="text-muted-ink">, {o.area}</span>}
        </p>
        <Numbers className="mt-3" of={o} />
        {o.warnings && <Warning>{o.warnings}</Warning>}
        <div className="mt-5 flex flex-wrap items-start gap-3">
          {o.signup_url && <Signup url={o.signup_url} />}
          <Link className={buttonClass(o.signup_url ? "plain" : "main")} href={`/clubs/${slug}/outings/${o.id}`}>
            Details
          </Link>
        </div>
      </div>
    </article>
  );
}

function Recent({ o, slug }: { o: Outing; slug: string }) {
  const change = o.answer?.check;
  return (
    <article className={`${CARD} p-5 sm:p-6`}>
      <p className="text-[14.5px] text-muted-ink">
        Last outing, <Day day={o.hike_on} />
      </p>
      <h3 className="mt-1 break-words font-display font-bold text-[1.35rem] leading-tight tracking-[-0.02em]">{o.title}</h3>
      <p className="mt-1 text-[15.5px]">{o.done?.route?.name ?? o.route_name}</p>
      {change && <p className="mt-3 font-medium text-[15px] text-climb">The leader changed this outing after you answered. Check your answer still fits.</p>}
      <Link className={buttonClass(o.answer && !change ? "plain" : "main", "mt-4 w-full sm:w-auto")} href={`/clubs/${slug}/outings/${o.id}#answer`}>
        {o.answer ? (change ? "Check my answer" : "Edit my answer") : "I went on this hike"}
      </Link>
    </article>
  );
}

/** What a new club does first. Routes come before anything that needs people or files. */
function Setup({ club: c, slug }: { club: Home; slug: string }) {
  const steps = [
    { done: c.routes > 0, title: "Add a route you already lead", text: "From the trail catalog, a GPX file, or typed in. Two minutes each.", href: `/clubs/${slug}/routes/new`, go: "Add a route" },
    { done: !!c.next || (c.lead?.hikes ?? 0) > 0, title: "Post an outing", text: "The next one, or one you’ve just done. Link to the club’s own signup.", href: `/clubs/${slug}/outings/new`, go: "Post an outing" },
    ...(c.admin ? [{ done: c.admin.people > 1 || c.admin.links > 0, title: "Invite a few members", text: "They ask to join from your link, and you approve each one.", href: `/clubs/${slug}/people#invite`, go: "Make a link" }] : []),
  ];
  const next = steps.findIndex((s) => !s.done);
  if (next < 0) return null;
  return (
    <section aria-labelledby="setup" className={`${CARD} p-5 sm:p-7`}>
      <h2 className={HEAD} id="setup">
        Get the club going
      </h2>
      <ol className="mt-5 divide-y divide-line">
        {steps.map((s, i) => (
          <li className="flex gap-4 py-4 first:pt-0 last:pb-0" key={s.title}>
            <span aria-hidden className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full font-semibold text-[14px] ${s.done ? "bg-forest text-paper" : "bg-raised"}`}>
              {s.done ? "✓" : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-[16px]">
                {s.title}
                {s.done && <span className="sr-only"> (done)</span>}
              </p>
              {!s.done && <p className="mt-0.5 text-[15px] text-muted-ink leading-relaxed">{s.text}</p>}
              {!s.done && (
                <Link className={buttonClass(i === next ? "main" : "plain", "mt-3")} href={s.href}>
                  {s.go}
                </Link>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export async function ClubHome({ club: c }: { club: Home }) {
  const { slug, id, name } = c.club;
  const leads = atLeast(c.role, "leader");
  const setup = c.routes > 0 ? await read<{ mine: Search[]; club: Search[] } | null>("my_hike_setup", { p_club: id }) : null;
  const searches = [...(setup?.club ?? []), ...(setup?.mine ?? [])].slice(0, 4);
  const fresh = !c.routes || (!c.next && !c.recent);
  return (
    <div className="space-y-8 sm:space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="break-words font-display font-extrabold text-[clamp(2rem,7vw,3.4rem)] leading-[1] tracking-[-0.04em] [text-wrap:balance]">{name}</h1>
          {c.club.region && <p className="mt-2 text-[16px] text-muted-ink">{c.club.region}</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          <OpenInApex path={`clubs/${slug}`} />
          {leads && c.routes > 0 && (
            <Link className={buttonClass(c.lead?.to_close.length ? "plain" : "main")} href={`/clubs/${slug}/outings/new`}>
              Post an outing
            </Link>
          )}
        </div>
      </div>

      {c.offered && <Offer club={id} name={name} />}
      {!!c.lead?.to_close.length && (
        <section aria-label="Ready to close" className="rounded-2xl bg-forest p-5 text-paper sm:p-6">
          {c.lead.to_close.map((o, i) => (
            <div className={`flex flex-wrap items-center justify-between gap-4 ${i ? "mt-4 border-paper/20 border-t pt-4" : ""}`} key={o.id}>
              <p className="min-w-0 text-[16px] leading-snug">
                <strong className="font-semibold">{o.title}</strong>, <Day day={o.hike_on} />. Back safely? Close it so members can say how it went.
              </p>
              <Link className={buttonClass("plain", "border-transparent bg-paper text-ink hover:bg-white")} href={`/clubs/${slug}/outings/${o.id}#close`}>
                Close outing
              </Link>
            </div>
          ))}
        </section>
      )}
      {!!c.admin?.waiting && (
        <Notice
          action={
            <Link className={buttonClass("plain")} href={`/clubs/${slug}/people`}>
              See who
            </Link>
          }
        >
          {c.admin.waiting === 1 ? "One person is" : `${c.admin.waiting} people are`} waiting to join.
        </Notice>
      )}
      {leads && fresh && <Setup club={c} slug={slug} />}

      <div className="grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:items-start lg:gap-10">
        <section aria-labelledby="next">
          <h2 className={HEAD} id="next">
            Next outing
          </h2>
          <div className="mt-4">
            {c.next ? <Next o={c.next} slug={slug} /> : <p className="max-w-[52ch] text-[16px] text-muted-ink leading-relaxed">Nothing is posted yet. {c.routes ? "The routes below are ones the club’s leaders have chosen, so you can look around in the meantime." : "When a leader posts one, it shows here."}</p>}
          </div>
        </section>
        <div className="space-y-8">
          {c.recent && <Recent o={c.recent} slug={slug} />}
          {c.to_answer > (c.recent && !c.recent.answer ? 1 : 0) && (
            <p className="text-[15.5px]">
              <Link className="underline underline-offset-4" href={`/clubs/${slug}/outings?show=done`}>
                {c.to_answer} recent outings you haven’t answered
              </Link>
              . If you didn’t go, there’s nothing to do.
            </p>
          )}
          {c.routes > 0 && (
            <section aria-labelledby="find">
              <h2 className={HEAD} id="find">
                Find a hike
              </h2>
              <ul className={`${CARD} mt-4 divide-y divide-line overflow-hidden`}>
                {searches.map((s) => (
                  <li key={s.id}>
                    <Link className="group flex min-h-16 items-center justify-between gap-4 px-5 py-3.5 hover:bg-raised/40" href={`/clubs/${slug}/find?search=${s.id}`}>
                      <span className="min-w-0">
                        <span className="block break-words font-semibold text-[16px]">{s.name}</span>
                        <SearchLine wants={s.wants} />
                      </span>
                      <ArrowRight aria-hidden className="size-4 shrink-0 text-muted-ink transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </li>
                ))}
                <li>
                  <Link className="group flex min-h-14 items-center justify-between gap-4 px-5 py-3.5 font-medium text-[15.5px] hover:bg-raised/40" href={`/clubs/${slug}/find`}>
                    All {c.routes} routes
                    <ArrowRight aria-hidden className="size-4 shrink-0 text-muted-ink transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              </ul>
            </section>
          )}
          {c.shortlists.length > 0 && (
            <section aria-labelledby="lists">
              <h2 className="font-display font-bold text-[1.35rem] tracking-[-0.02em]" id="lists">
                Shortlists
              </h2>
              <ul className="mt-2 divide-y divide-line border-line border-y">
                {c.shortlists.map((l) => (
                  <li key={l.id}>
                    <Link className="flex min-h-12 items-center justify-between gap-4 py-2.5 text-[15.5px] underline-offset-4 hover:underline" href={`/clubs/${slug}/shortlists/${l.id}`}>
                      <span className="min-w-0 break-words">{l.title}</span>
                      {!l.shared && <span className="shrink-0 text-[14px] text-muted-ink">Leaders only</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {(c.sums.all.hikes > 0 || leads) && (
        <section aria-labelledby="sums" className="border-line border-t pt-8">
          <h2 className={HEAD} id="sums">
            What the club has done
          </h2>
          <Sums all={c.sums.all} year={c.sums.year} />
        </section>
      )}
      {c.club.about && <p className="max-w-[62ch] whitespace-pre-line break-words border-line border-t pt-6 text-[16px] leading-relaxed">{c.club.about}</p>}
      {c.role !== "owner" && <LeaveClub id={id} name={name} />}
    </div>
  );
}
