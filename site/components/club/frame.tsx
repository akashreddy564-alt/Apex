import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { cache, type ReactNode } from "react";

import { Door } from "@/components/account/door";
import { buttonClass } from "@/lib/look";
import { atLeast, ROLES, type Home, type MyClubs } from "@/lib/club";
import { read, type Me } from "@/lib/server/apex";

import { ClubTabs } from "./tabs";

const isSlug = (s: string) => /^[a-z0-9-]{2,60}$/.test(s);
export const isId = (s: string | undefined): s is string => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s ?? "");

const home = cache((slug: string) => read<Home | null>("club_home", { p_slug: slug }));
const clubs = cache(() => read<MyClubs | null>("my_clubs"));

/** The same words whether there's no such page or it isn't theirs to see. */
export function NotHere({ children }: { children?: ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl px-5 pt-14 sm:px-8 sm:pt-20">
      <h1 className="font-display font-extrabold text-[clamp(1.9rem,6vw,2.8rem)] leading-[1.02] tracking-[-0.035em]">Nothing here for you</h1>
      <p className="mt-4 text-[1.06rem] text-muted-ink leading-relaxed">{children ?? "This address doesn’t lead anywhere, or it’s only for members of a club you’re not in right now. Check that you’re signed in with the account you joined with."}</p>
      <Link className={buttonClass("main", "mt-6")} href="/clubs">
        Your clubs
      </Link>
    </div>
  );
}

/** A page inside a club: lets in its members, and shows everyone else the same nothing. */
export async function InClub({ slug, here, children }: { slug: string; here: string; children: (club: Home, me: Me) => ReactNode }) {
  return (
    <Door bare here={here} why="Sign in to see this page">
      {async (me) => {
        const club = isSlug(slug) ? await home(slug) : null;
        if (!club) return <NotHere />;
        const mine = (await clubs())?.clubs ?? [];
        return (
          <>
            <div className="border-line border-b bg-white/40">
              <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 px-5 sm:px-8">
                <div className="flex min-h-14 min-w-0 items-center gap-2.5 py-2">
                  {mine.length > 1 ? (
                    <details className="group relative min-w-0">
                      <summary className="press flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-semibold text-[15.5px] [&::-webkit-details-marker]:hidden">
                        <span className="min-w-0 truncate">{club.club.name}</span>
                        <ChevronDown aria-hidden className="size-4 shrink-0 transition-transform group-open:rotate-180" />
                        <span className="sr-only">Switch club</span>
                      </summary>
                      <ul className="absolute top-full left-0 z-20 w-72 max-w-[calc(100vw-2.5rem)] rounded-2xl bg-white p-1.5 shadow-[0_18px_40px_-14px_rgb(28_33_30/0.35)] ring-1 ring-line">
                        {mine.map((c) => (
                          <li key={c.id}>
                            <Link aria-current={c.id === club.club.id ? "page" : undefined} className="flex min-h-11 items-center rounded-xl px-3 py-2 text-[15px] hover:bg-raised/60 aria-[current]:font-semibold" href={`/clubs/${c.slug}`}>
                              <span className="min-w-0 break-words">{c.name}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : (
                    <Link className="min-w-0 truncate py-2 font-semibold text-[15.5px]" href={`/clubs/${slug}`}>
                      {club.club.name}
                    </Link>
                  )}
                  {club.role !== "member" && <span className="shrink-0 rounded-full bg-raised px-2.5 py-1 font-medium text-[13px]">{ROLES[club.role]}</span>}
                </div>
                <ClubTabs admin={atLeast(club.role, "admin")} slug={slug} waiting={club.admin?.waiting ?? 0} />
              </div>
            </div>
            <div className="mx-auto max-w-6xl px-5 pt-8 sm:px-8 sm:pt-11">{children(club, me)}</div>
          </>
        );
      }}
    </Door>
  );
}

export function Head({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-8">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <h1 className="min-w-0 break-words font-display font-extrabold text-[clamp(1.9rem,5.5vw,2.9rem)] leading-[1.02] tracking-[-0.035em] [text-wrap:balance]">{title}</h1>
        {action}
      </div>
      {children && <div className="mt-3 max-w-[62ch] text-[1.04rem] text-muted-ink leading-relaxed">{children}</div>}
    </div>
  );
}
