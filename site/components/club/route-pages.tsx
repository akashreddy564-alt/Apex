import { Pencil } from "lucide-react";
import Link from "next/link";

import { buttonClass } from "@/lib/look";
import { atLeast, type Home, type Route, type RoutePage } from "@/lib/club";
import { read } from "@/lib/server/apex";

import { Again, BigNumbers, Ground, Led, Numbers, OpenInApex } from "./facts";
import { Head, NotHere } from "./frame";
import { Day } from "./home-bits";
import { MiniPoster } from "./parts/poster";
import { RouteForm } from "./route-form";
import { AddNote, DeleteNote, PutBack, SaveRoute } from "./route-bits";

const LEADERS = "Only the club’s leaders can change routes. If you think you should be one, ask an admin.";

export async function NewRoute({ club: c }: { club: Home }) {
  if (!atLeast(c.role, "leader")) return <NotHere>{LEADERS}</NotHere>;
  return (
    <>
      <Head title="Add a route">One way of doing a hike. If you do a short loop and a long one in the same park, add each of them.</Head>
      <RouteForm club={c.club} />
    </>
  );
}

const fetchRoute = async (c: Home, id: string) => {
  const r = await read<RoutePage | null>("club_route", { p_route: id });
  return r?.club.id === c.club.id ? r : null;
};

export async function EditRoute({ club: c, id }: { club: Home; id: string }) {
  const r = await fetchRoute(c, id);
  if (!r?.leads) return <NotHere>{r ? LEADERS : undefined}</NotHere>;
  return (
    <>
      <Head title="Change this route" />
      <RouteForm club={c.club} key={r.revision} route={r} />
    </>
  );
}

export async function RouteView({ club: c, id }: { club: Home; id: string }) {
  const r = await fetchRoute(c, id);
  if (!r) return <NotHere />;
  const at = `/clubs/${c.club.slug}`;
  return (
    <article>
      <div className="overflow-hidden rounded-[28px] bg-white ring-1 ring-line">
        <MiniPoster className="h-32 sm:h-52" seed={r.id} />
        <div className="p-5 sm:p-9">
          {r.status !== "shared" && <p className="mb-3 w-fit rounded-full bg-raised px-3 py-1 font-semibold text-[14px]">{r.status === "draft" ? "Draft, only leaders see it" : "Retired, kept for past outings"}</p>}
          <h1 className="break-words font-display font-extrabold text-[clamp(1.9rem,6vw,3.1rem)] leading-[1.02] tracking-[-0.035em] [text-wrap:balance]">{r.name}</h1>
          {r.area && <p className="mt-2 text-[17px] text-muted-ink">{r.area}</p>}
          <div className="mt-7">
            <BigNumbers of={r} />
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            {r.leads && r.status !== "retired" && (
              <Link className={buttonClass()} href={`${at}/outings/new?route=${r.id}`}>
                Plan an outing here
              </Link>
            )}
            {r.status === "shared" && <SaveRoute id={r.id} saved={r.saved} />}
            <OpenInApex path={`clubs/${c.club.slug}/routes/${r.id}`} />
            {r.leads && (
              <Link className={buttonClass("plain")} href={`${at}/routes/${r.id}/edit`}>
                <Pencil aria-hidden className="size-4" /> Change
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-2 lg:gap-14">
        <div className="space-y-10">
          <section aria-labelledby="ground">
            <h2 className="mb-3 font-display font-bold text-[1.5rem] tracking-[-0.025em]" id="ground">
              What it’s like
            </h2>
            <Ground of={r} />
            <p className="mt-4 text-[14.5px] text-muted-ink leading-relaxed">Estimated effort uses the Shenandoah formula: distance and climb, nothing else. It can’t know the footing, the weather or how you feel, and no park has graded this route.</p>
          </section>
          <section aria-labelledby="again">
            <h2 className="mb-2 font-display font-bold text-[1.5rem] tracking-[-0.025em]" id="again">
              Would repeat
            </h2>
            <Again className="text-[16.5px]" led={r.led} told={r.again} />
            <p className="mt-2 text-[14.5px] text-muted-ink leading-relaxed">From members who did the whole route, updated weekly and only with five or more answers. It isn’t a score, and it has nothing to do with anyone’s own ranking.</p>
          </section>
        </div>
        <div className="space-y-10">
          <section aria-labelledby="notes">
            <h2 className="mb-2 font-display font-bold text-[1.5rem] tracking-[-0.025em]" id="notes">
              What leaders have seen
            </h2>
            {r.notes.length === 0 && <p className="text-[16px] text-muted-ink">No notes yet.</p>}
            <ul className="divide-y divide-line">
              {r.notes.map((n) => (
                <li className="flex items-start justify-between gap-4 py-3" key={n.id}>
                  <div className="min-w-0">
                    <p className="whitespace-pre-line break-words text-[16px] leading-relaxed">{n.body}</p>
                    <p className="mt-0.5 text-[14.5px] text-muted-ink">
                      Seen <Day day={n.seen_on} />
                    </p>
                  </div>
                  {r.leads && <DeleteNote id={n.id} />}
                </li>
              ))}
            </ul>
            {r.leads && <AddNote route={r.id} today={c.club.today} />}
          </section>
          <section aria-labelledby="outings">
            <h2 className="mb-2 font-display font-bold text-[1.5rem] tracking-[-0.025em]" id="outings">
              Outings here
            </h2>
            {r.hikes.length === 0 ? (
              <p className="text-[16px] text-muted-ink">None yet.</p>
            ) : (
              <>
                <p className="text-[15.5px] text-muted-ink">
                  <Led last={r.last_led} led={r.led} />
                </p>
                <ul className="mt-2 divide-y divide-line border-line border-y">
                  {r.hikes.map((h) => (
                    <li key={h.id}>
                      <Link className="flex min-h-12 items-center justify-between gap-4 py-2 text-[15.5px] underline-offset-4 hover:underline" href={`${at}/outings/${h.id}`}>
                        <span className="min-w-0 break-words">{h.title}</span>
                        <span className="shrink-0 text-muted-ink">
                          <Day day={h.hike_on} />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
          {r.leads && <PutBack club={c.club} route={r} />}
        </div>
      </div>
    </article>
  );
}

function RouteList({ title, all, none, at }: { title: string; all: Route[]; none: string; at: string }) {
  return (
    <section className="mt-10 first:mt-0">
      <h2 className="font-display font-bold text-[1.5rem] tracking-[-0.025em]">{title}</h2>
      {all.length === 0 && <p className="mt-2 text-[16px] text-muted-ink">{none}</p>}
      <ul className="mt-3 divide-y divide-line">
        {all.map((r) => (
          <li className="py-4" key={r.id}>
            <Link className="break-words font-semibold text-[17px] underline-offset-4 hover:underline" href={`${at}/routes/${r.id}`}>
              {r.name}
            </Link>
            <p className="text-[15px] text-muted-ink">{r.area}</p>
            <Numbers className="mt-1" of={r} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Drafts and retired routes, for leaders. */
export async function RoutesPage({ club: c }: { club: Home }) {
  if (!atLeast(c.role, "leader")) return <NotHere>{LEADERS}</NotHere>;
  const [drafts, retired] = await Promise.all(["draft", "retired"].map((s) => read<Route[]>("club_routes_list", { p_club: c.club.id, p_status: s })));
  return (
    <>
      <Head title="Draft and retired routes">Only leaders see these.</Head>
      <RouteList at={`/clubs/${c.club.slug}`} all={drafts!} none="No drafts." title="Drafts" />
      <RouteList at={`/clubs/${c.club.slug}`} all={retired!} none="Nothing retired." title="Retired" />
    </>
  );
}
