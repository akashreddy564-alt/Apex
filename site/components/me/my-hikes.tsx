import Link from "next/link";

import { Numbers } from "@/components/club/facts";
import { CARD, HEAD, buttonClass } from "@/lib/look";
import type { Board } from "@/lib/boards";
import type { ClubRef, Route, Search, Wants } from "@/lib/club";
import { db, read } from "@/lib/server/apex";

import { BoardRow } from "./board-bits";
import { History, type HistoryRow, MyAnswers, type OldAnswer, Plans, Usual } from "./history";

/** Everything here is this person's own. Nobody else is shown it. */
export async function MyHikes() {
  const client = await db();
  const [history, answers, saved, setup, best, plans] = await Promise.all([
    read<HistoryRow[]>("my_history", { p_limit: 50, p_offset: 0 }),
    read<OldAnswer[]>("my_answers", { p_offset: 0 }),
    read<(Route & { club: ClubRef })[]>("my_saved_routes"),
    read<{ wants: Wants; mine: Search[] } | null>("my_hike_setup", {}),
    read<Board[]>("my_trail_board_by", { p: { limit: 3 } }),
    client!.from("hike_imports").select("id,title,distance_m,gain_m").eq("kind", "plan").order("created_at", { ascending: false }).limit(50),
  ]);
  if (plans.error) throw new Error("imports unavailable");
  return (
    <div className="grid gap-14 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
      <div className="min-w-0 space-y-14">
        <section aria-labelledby="log">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className={HEAD} id="log">
              What you’ve hiked
            </h2>
            <Link className={buttonClass(history.length ? "plain" : "main")} href="/import">
              Import hikes
            </Link>
          </div>
          <History first={history} />
        </section>
        {plans.data.length > 0 && <Plans plans={plans.data} />}
      </div>
      <div className="min-w-0 space-y-12">
        {best.length > 0 && (
          <section aria-labelledby="best">
            <h2 className="font-display font-bold text-[1.6rem] tracking-[-0.025em]" id="best">
              Your top hikes
            </h2>
            <ol className="mt-2 divide-y divide-line border-line border-y">
              {best.map((r) => (
                <BoardRow key={r.trail_id} level={null} r={{ ...r, score: Number(r.score) }} ranged={false} some={false} />
              ))}
            </ol>
            <Link className="mt-2 inline-flex min-h-11 items-center underline underline-offset-4" href="/rankings">
              All {best[0]!.total} in your ranking
            </Link>
          </section>
        )}
        <section aria-labelledby="saved">
          <h2 className="font-display font-bold text-[1.6rem] tracking-[-0.025em]" id="saved">
            Saved club routes
          </h2>
          {saved.length === 0 && <p className="mt-2 text-[16px] text-muted-ink">Save a route in your club’s library and it shows here.</p>}
          <ul className="mt-3 space-y-3">
            {saved.map((r) => (
              <li className={`${CARD} p-4`} key={r.id}>
                <Link className="break-words font-semibold text-[16.5px] underline-offset-4 hover:underline" href={`/clubs/${r.club.slug}/routes/${r.id}`}>
                  {r.name}
                </Link>
                <p className="text-[14.5px] text-muted-ink">{[r.area, r.club.name].filter(Boolean).join(", ")}</p>
                <Numbers className="mt-1.5" of={r} />
              </li>
            ))}
          </ul>
        </section>
        <MyAnswers first={answers} />
        <Usual searches={setup?.mine ?? []} wants={setup?.wants ?? {}} />
      </div>
    </div>
  );
}
