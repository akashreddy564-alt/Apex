import Link from "next/link";

import { isId } from "@/components/club/frame";
import { buttonClass } from "@/lib/look";
import type { Board } from "@/lib/boards";
import { read } from "@/lib/server/apex";

import { BoardFilters, BoardRow } from "./board-bits";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PAGE = 50;

export async function Rankings({ asked }: { asked: Record<string, string | string[] | undefined> }) {
  const groups = await read<{ id: string; name: string }[]>("my_groups");
  const show = one(asked.show) === "friends" || (isId(one(asked.show)) && groups.some((g) => g.id === one(asked.show))) ? one(asked.show) : "mine";
  const level = /^([0-4]|none)$/.test(one(asked.effort)) ? one(asked.effort) : null;
  const metres = (v: string) => (/^\d{1,6}$/.test(v) ? Number(v) : undefined);
  const [min_m, max_m] = [metres(one(asked.min)), metres(one(asked.max))];
  const from = Math.min(5000, metres(one(asked.from)) ?? 0);
  const p = { ...(level && { levels: [level] }), min_m, max_m, limit: PAGE, offset: from };
  const rows: (Board & { avg_score?: number })[] = show === "mine" ? await read("my_trail_board_by", { p }) : show === "friends" ? await read("friends_trail_board_by", { p }) : await read("group_trail_board_by", { g: show, p });
  const total = rows[0]?.total ?? 0;
  const some = !!level || min_m !== undefined || max_m !== undefined;
  const at = (next: number) => `/rankings?${new URLSearchParams({ show, ...(level && { effort: level }), ...(min_m !== undefined && { min: String(min_m) }), ...(max_m !== undefined && { max: String(max_m) }), ...(next && { from: String(next) }) })}`;
  return (
    <>
      <BoardFilters groups={groups.map(({ id, name }) => ({ id, name }))} level={level} max={max_m} min={min_m} show={show} />
      <p className="mt-6 max-w-[62ch] text-[15.5px] text-muted-ink leading-relaxed">
        {show === "mine" ? "Your own order, from the hikes you’ve ranked in the app. Only you can change it." : show === "friends" ? "Trails that you or the people you follow have ranked, averaged. A trail needs two people to show." : "Trails your group has ranked, averaged. A trail needs three people to show."}
      </p>
      {rows.length === 0 ? (
        <div className="mt-6">
          <p className="text-[16.5px]">{some ? "No ranked hikes fit that." : show === "mine" ? "You haven’t ranked a hike yet. You rank them in the Apex app, right after you log one." : "Nothing here yet."}</p>
          {some && (
            <Link className={buttonClass("plain", "mt-4")} href={`/rankings?show=${show}`}>
              Show every hike
            </Link>
          )}
        </div>
      ) : (
        <>
          <p className="mt-5 font-semibold text-[16px]" role="status">
            {total === 1 ? "1 hike" : `${total.toLocaleString("en-US")} hikes`}
          </p>
          <ol className="mt-2 max-w-4xl divide-y divide-line border-line border-y">
            {rows.map((r) => (
              <BoardRow key={r.trail_id} level={level} r={{ ...r, score: Number(r.score ?? r.avg_score) }} ranged={min_m !== undefined || max_m !== undefined} some={some} />
            ))}
          </ol>
          <div className="mt-5 flex gap-3">
            {from > 0 && (
              <Link className={buttonClass("plain")} href={at(Math.max(0, from - PAGE))}>
                Higher
              </Link>
            )}
            {from + rows.length < total && (
              <Link className={buttonClass("plain")} href={at(from + PAGE)}>
                Lower
              </Link>
            )}
          </div>
        </>
      )}
    </>
  );
}
