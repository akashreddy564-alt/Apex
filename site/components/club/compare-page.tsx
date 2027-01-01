import Link from "next/link";

import { buttonClass } from "@/lib/look";
import { atLeast, type Home, type RoutePage, type Shortlist } from "@/lib/club";
import { read } from "@/lib/server/apex";

import { Head, isId, NotHere } from "./frame";
import { SaveShortlist, ShareShortlist, ShortlistTools, SideBySide } from "./compare-bits";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export async function ComparePage({ club: c, asked }: { club: Home; asked: Record<string, string | string[] | undefined> }) {
  const ids = [...new Set(one(asked.routes).split(",").filter(isId))].slice(0, 3);
  const all = await Promise.all(ids.map((id) => read<RoutePage | null>("club_route", { p_route: id })));
  const routes = all.filter((r): r is RoutePage => r?.club.id === c.club.id);
  const leads = atLeast(c.role, "leader");
  if (routes.length < 2)
    return (
      <>
        <Head title="Compare routes">Pick two or three routes to see them side by side.</Head>
        <Link className={buttonClass()} href={`/clubs/${c.club.slug}/find`}>
          Find routes
        </Link>
      </>
    );
  return (
    <>
      <Head title="Side by side" />
      <SideBySide club={c.club} leads={leads} routes={routes} />
      {leads && routes.every((r) => r.status === "shared") && <SaveShortlist club={c.club} routes={routes.map((r) => r.id)} />}
    </>
  );
}

export async function ShortlistPage({ club: c, id }: { club: Home; id: string }) {
  const s = await read<Shortlist | null>("club_shortlist", { p_list: id });
  if (s?.club.id !== c.club.id) return <NotHere />;
  return (
    <>
      <Head title={s.title}>{s.note}</Head>
      {s.leads && <p className="-mt-4 mb-6 w-fit rounded-full bg-raised px-3 py-1 font-semibold text-[14px]">{s.shared ? "Every member can see this" : "Only leaders see this"}</p>}
      {s.routes.length ? <SideBySide club={c.club} leads={s.leads} routes={s.routes} /> : <p className="text-[16px] text-muted-ink">No routes left in it.</p>}
      {s.leads && (
        <div className="mt-10 flex flex-wrap items-start gap-3 border-line border-t pt-6">
          {s.routes.length > 0 && <ShareShortlist list={s} />}
          <ShortlistTools list={s} />
        </div>
      )}
    </>
  );
}
