import { Plus } from "lucide-react";
import Link from "next/link";

import { buttonClass } from "@/lib/look";
import { atLeast, type Home, type Search, type Wants } from "@/lib/club";
import { modeOf, textOf, wantsOf } from "@/lib/finder";
import { read } from "@/lib/server/apex";

import { Finder, type Results } from "./finder";
import { Head, isId } from "./frame";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function FindPage({ club: c, asked }: { club: Home; asked: Record<string, string | string[] | undefined> }) {
  const leads = atLeast(c.role, "leader");
  const setup = await read<{ wants: Wants; mine: Search[]; club: Search[] } | null>("my_hike_setup", { p_club: c.club.id });
  const all = [...(setup?.club ?? []), ...(setup?.mine ?? [])];
  const from = isId(one(asked.search)) ? all.find((s) => s.id === one(asked.search)) : undefined;
  const wants = from?.wants ?? wantsOf(asked);
  const mode = modeOf(asked);
  const text = textOf(asked);
  const first = await read<Results>("find_club_routes", { p_club: c.club.id, p_wants: wants, p_mode: mode, p_text: text, p_offset: 0 });
  return (
    <>
      <Head
        action={
          leads && (
            <Link className={buttonClass("plain")} href={`/clubs/${c.club.slug}/routes/new`}>
              <Plus aria-hidden className="size-4" /> Add a route
            </Link>
          )
        }
        title="Find a hike"
      >
        Routes the club’s leaders have chosen. Estimated effort comes from distance and climb only, so read the pace, the terrain and the leader’s warning too.
      </Head>
      <Finder club={c.club} drafts={c.lead?.draft_routes ?? 0} first={first} leads={leads} mode={mode} searches={{ club: setup?.club ?? [], mine: setup?.mine ?? [] }} text={text} usual={setup?.wants ?? {}} wants={wants} />
    </>
  );
}
