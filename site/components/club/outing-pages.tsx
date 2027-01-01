import { Pencil, Repeat } from "lucide-react";
import Link from "next/link";

import { CARD, buttonClass } from "@/lib/look";
import { atLeast, type Home, type Outing, type OutingPage, type Route, type RoutePage } from "@/lib/club";
import type { Me } from "@/lib/server/apex";
import { read } from "@/lib/server/apex";

import { BigNumbers, Ground, Numbers, OpenInApex } from "./facts";
import { Head, isId, NotHere } from "./frame";
import { Signup } from "./home";
import { Day } from "./home-bits";
import { AnswerForm } from "./answer-form";
import { CloseForm, OutingActions, Notes, Share, Took, Variation } from "./outing-bits";
import { OutingForm } from "./outing-form";
import { Patch } from "./parts/patch";
import { MiniPoster } from "./parts/poster";

const LEADERS = "Only the club’s leaders can plan outings. If you think you should be one, ask an admin.";
type Asked = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const fetchOuting = async (c: Home, id: string) => {
  const o = await read<OutingPage | null>("club_hike", { p_hike: id });
  return o?.club.id === c.club.id ? o : null;
};

const SHOWS = { coming: "Coming up", done: "Done", drafts: "Drafts", off: "Called off" } as const;

export async function OutingsPage({ club: c, asked }: { club: Home; asked: Asked }) {
  const leads = atLeast(c.role, "leader");
  const kinds = (Object.keys(SHOWS) as (keyof typeof SHOWS)[]).filter((k) => leads || k !== "drafts");
  const kind = kinds.find((k) => k === one(asked.show)) ?? "coming";
  const from = Math.min(10_000, Math.max(0, Math.trunc(Number(one(asked.from))) || 0));
  const { hikes, more } = await read<{ hikes: Outing[]; more: boolean }>("club_hikes_list", { p_club: c.club.id, p_kind: kind, p_offset: from });
  const at = `/clubs/${c.club.slug}/outings`;
  return (
    <>
      <Head
        action={
          leads && (
            <Link className={buttonClass()} href={`${at}/new`}>
              Post an outing
            </Link>
          )
        }
        title="Club outings"
      >
        Hikes a leader planned or led. Nobody’s own hikes show up here.
      </Head>
      <nav aria-label="Which outings" className="flex w-fit max-w-full overflow-x-auto rounded-full bg-raised p-1 [scrollbar-width:none]">
        {kinds.map((k) => (
          <Link aria-current={k === kind ? "page" : undefined} className="flex min-h-11 shrink-0 items-center rounded-full px-4 font-semibold text-[14.5px] text-muted-ink hover:text-ink aria-[current]:bg-white aria-[current]:text-ink aria-[current]:shadow-[0_1px_3px_rgb(28_33_30/0.14)]" href={k === "coming" ? at : `${at}?show=${k}`} key={k}>
            {SHOWS[k]}
          </Link>
        ))}
      </nav>
      {hikes.length === 0 && <p className="mt-8 max-w-[56ch] text-[16px] text-muted-ink leading-relaxed">{{ coming: "Nothing is posted yet. When a leader posts an outing, it shows here.", done: "No outing has been closed yet. A leader closes one after everyone’s back.", drafts: "No drafts.", off: "Nothing has been called off." }[kind]}</p>}
      <ul className="mt-6 grid gap-3 lg:grid-cols-2">
        {hikes.map((o) => (
          <li className={`${CARD} relative p-5`} key={o.id}>
            <p className="font-semibold text-[14.5px] text-forest">
              <Day day={o.hike_on} />
              {kind === "coming" && o.hike_on < c.club.today && <span className="font-normal text-muted-ink">, waiting for the leader to close it</span>}
            </p>
            <h2 className="mt-0.5 break-words font-semibold text-[18px] leading-snug">
              <Link className="underline-offset-4 after:absolute after:inset-0 after:rounded-2xl hover:underline" href={`${at}/${o.id}`}>
                {o.title}
              </Link>
            </h2>
            <p className="text-[15.5px] text-muted-ink">{o.done?.route?.name ?? o.route_name}</p>
            <Numbers className="mt-2.5" of={{ ...o, ...(o.done && { distance_m: o.done.distance_m, gain_m: o.done.gain_m }) }} />
            {kind === "done" && <p className="mt-2.5 text-[14.5px] text-muted-ink">{o.answer ? (o.answer.check ? "Changed since you answered" : { full: "You did it all", partial: "You did part of it", skipped: "You didn’t go" }[o.answer.attended]) : "Were you there?"}</p>}
          </li>
        ))}
      </ul>
      {(from > 0 || more) && (
        <div className="mt-6 flex gap-3">
          {from > 0 && (
            <Link className={buttonClass("plain")} href={`${at}?show=${kind}&from=${Math.max(0, from - 30)}`}>
              Newer
            </Link>
          )}
          {more && (
            <Link className={buttonClass("plain")} href={`${at}?show=${kind}&from=${from + 30}`}>
              Older
            </Link>
          )}
        </div>
      )}
    </>
  );
}

/** Starts empty, from a route someone picked, or from an outing worth doing again. */
export async function NewOuting({ club: c, asked }: { club: Home; asked: Asked }) {
  if (!atLeast(c.role, "leader")) return <NotHere>{LEADERS}</NotHere>;
  const [routeId, fromId] = [one(asked.route), one(asked.from)];
  const [shared, from, picked] = await Promise.all([
    read<Route[]>("club_routes_list", { p_club: c.club.id }),
    isId(fromId) ? fetchOuting(c, fromId) : null,
    isId(routeId) ? read<RoutePage | null>("club_route", { p_route: routeId }) : null,
  ]);
  const start = picked?.club.id === c.club.id ? picked : undefined;
  const routes = start && !shared.some((r) => r.id === start.id) ? [start, ...shared] : shared;
  const walked = from?.done?.route?.id ?? from?.route_id;
  const again = routes.find((r) => r.id === walked);
  return (
    <>
      <Head title={from ? "Do it again" : "Post an outing"}>{from ? "The title, route and pace come from last time. The day, the notes and the signup link start fresh." : "Members see it here. Your club’s own signup, waiver and calendar stay in charge."}</Head>
      <OutingForm again={from ? { title: from.title, pace: from.pace } : undefined} club={c.club} key={start?.id ?? from?.id ?? "new"} routes={routes} start={start?.id ?? again?.id} today={c.club.today} />
    </>
  );
}

export async function EditOuting({ club: c, id }: { club: Home; id: string }) {
  const o = await fetchOuting(c, id);
  if (!o?.leads) return <NotHere>{o ? LEADERS : undefined}</NotHere>;
  if (o.status === "closed" || o.status === "cancelled") return <NotHere>{o.status === "closed" ? "This outing is closed. Correct it from its own page." : "This outing was called off, so it can’t be changed."}</NotHere>;
  return (
    <>
      <Head title="Change this outing" />
      <OutingForm club={c.club} key={o.version} outing={o} routes={await read<Route[]>("club_routes_list", { p_club: c.club.id })} today={c.club.today} />
    </>
  );
}

export async function OutingView({ club: c, id }: { club: Home; id: string; me: Me }) {
  const o = await fetchOuting(c, id);
  if (!o) return <NotHere />;
  const at = `/clubs/${c.club.slug}`;
  const today = c.club.today;
  const closed = o.status === "closed";
  const shown = { ...o, ...(o.done && { distance_m: o.done.distance_m, gain_m: o.done.gain_m, level: o.done.as_planned ? o.level : null }) };
  // The words above the title say where it stands.
  const standing = closed ? "Done" : o.status === "cancelled" ? "Called off" : o.status === "draft" ? "Draft, only leaders see it" : o.hike_on < today ? "Waiting for the leader to close it" : o.hike_on === today ? "Today" : "Coming up";
  const ready = o.leads && (o.status === "published" || o.status === "draft") && o.hike_on <= today;
  return (
    <article>
      <div className="overflow-hidden rounded-[28px] bg-white ring-1 ring-line">
        <div className="relative">
          <MiniPoster className={closed ? "h-36 sm:h-52" : "h-28 sm:h-44"} seed={o.route_id} />
          {closed && <Patch className="-bottom-10 absolute right-5 size-28 rotate-3 sm:right-10 sm:size-36" line={new Date(`${o.hike_on}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toUpperCase()} seed={o.id} />}
        </div>
        <div className="p-5 sm:p-9">
          <p className={`font-semibold text-[15px] ${o.status === "cancelled" ? "text-d5" : "text-forest"} ${closed ? "pr-28" : ""}`}>
            <Day day={o.hike_on} />. {standing}
          </p>
          <h1 className={`mt-1.5 break-words font-display font-extrabold text-[clamp(1.9rem,6vw,3.1rem)] leading-[1.02] tracking-[-0.035em] [text-wrap:balance] ${closed ? "pr-24 sm:pr-36" : ""}`}>{o.title}</h1>
          <p className="mt-2 text-[17px]">
            <Link className="underline underline-offset-4" href={`${at}/routes/${o.done?.route?.id ?? o.route_id}`}>
              {o.done?.route?.name ?? o.route_name}
            </Link>
            {o.area && <span className="text-muted-ink">, {o.area}</span>}
          </p>
          {closed && o.done && <Variation done={o.done} planned={o} />}
          <div className="mt-7">
            <BigNumbers of={shown} />
          </div>
          {o.status === "published" && o.signup_url && o.hike_on >= today && (
            <div className="mt-7">
              <Signup url={o.signup_url} />
            </div>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <OpenInApex path={`clubs/${c.club.slug}/outings/${o.id}`} />
            {o.leads && (o.status === "draft" || o.status === "published") && (
              <Link className={buttonClass("plain")} href={`${at}/outings/${o.id}/edit`}>
                <Pencil aria-hidden className="size-4" /> Change
              </Link>
            )}
            {o.leads && (closed || o.status === "cancelled") && (
              <Link className={buttonClass("plain")} href={`${at}/outings/new?from=${o.id}`}>
                <Repeat aria-hidden className="size-4" /> Do it again
              </Link>
            )}
            {o.status !== "draft" && o.status !== "cancelled" && o.leads && <Share outing={o} slug={c.club.slug} />}
          </div>
        </div>
      </div>

      {ready && <CloseForm outing={o} routes={await read<Route[]>("club_routes_list", { p_club: c.club.id })} today={today} />}

      <div className="mt-10 grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
        {closed && (
          <section aria-labelledby="answer" className="scroll-mt-6">
            <AnswerForm key={`${o.answer?.version ?? 0}-${o.version}`} outing={o} />
          </section>
        )}
        <div className="space-y-10">
          {closed && <Took of={o} />}
          <section aria-labelledby="ground">
            <h2 className="mb-3 font-display font-bold text-[1.5rem] tracking-[-0.025em]" id="ground">
              {closed ? "What was planned" : "What it’s like"}
            </h2>
            <Ground of={o} />
            {o.note && (
              <div className="mt-5">
                <p className="whitespace-pre-line break-words text-[16px] leading-relaxed">{o.note}</p>
                {o.noted_on && (
                  <p className="mt-1 text-[14.5px] text-muted-ink">
                    From the leader, <Day day={o.noted_on} />
                  </p>
                )}
              </div>
            )}
          </section>
          {o.notes && o.notes.length > 0 && <Notes hike={o.id} notes={o.notes} />}
        </div>
      </div>
      {o.leads && <OutingActions slug={c.club.slug} outing={o} routes={closed ? await read<Route[]>("club_routes_list", { p_club: c.club.id }) : []} today={today} />}
    </article>
  );
}
