import type { ReactNode } from "react";

import { MiniPoster } from "@/components/club/parts/poster";
import { who, type Me } from "@/lib/server/apex";

import { FinishAccount, NewTerms, SignIn } from "./gate";
import { Retry } from "./retry";
import { Notice } from "./ui";

/** Said when clubs aren't on, here or in the database. Nothing stands in for them. */
export function Closed() {
  return (
    <div className="max-w-xl overflow-hidden rounded-[28px] bg-white ring-1 ring-line">
      <MiniPoster className="h-36" seed="not open yet" />
      <div className="p-6 sm:p-8">
        <h2 className="font-display font-bold text-[1.5rem] tracking-[-0.02em]">Clubs aren’t open right now</h2>
        <p className="mt-2 text-muted-ink leading-relaxed">Nothing has been lost. If you were sent here by your club, check with them, or try again later.</p>
      </div>
    </div>
  );
}

/**
 * Lets in someone who's signed in, as Supabase answers it on this request.
 * Everyone else signs in or finishes their account right here, and is still on
 * the same page afterwards.
 */
export async function Door({ here, why, back, evenOff = false, bare = false, children }: { here: string; why?: string; back?: string; /** Still useful while clubs are off: leaving, downloading, deleting. */ evenOff?: boolean; /** Nothing around it sets the margins, so what stops people here brings its own. */ bare?: boolean; children: (me: Me) => ReactNode }) {
  const me = await who();
  const stop = (what: ReactNode) => (bare ? <div className="mx-auto w-full max-w-2xl px-5 pt-12 sm:px-8 sm:pt-20">{what}</div> : what);
  if (me.state === "closed") return stop(<Closed />);
  if (me.state === "broken")
    return stop(
      <Notice action={<Retry />} tone="bad">
        Apex can’t load your account right now.
      </Notice>
    );
  if (me.state === "out") return stop(<SignIn back={back} next={here} why={why} />);
  if (me.state === "setup") return stop(me.profile?.terms_accepted_at ? <NewTerms /> : <FinishAccount name={me.profile?.display_name ?? me.name} username={me.profile?.username ?? ""} />);
  if (me.state !== "in" || (!me.on && !evenOff)) return stop(<Closed />);
  return children(me);
}
