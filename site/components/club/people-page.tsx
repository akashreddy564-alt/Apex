import { atLeast, type ClubSettings, type Home, type Invite, type Person } from "@/lib/club";
import type { Me } from "@/lib/server/apex";
import { read } from "@/lib/server/apex";

import { Head, NotHere } from "./frame";
import { Details, Ending, Handover, Invites, Members, Removed, Requests, type People } from "./people-bits";

const H2 = "font-display font-bold text-[1.6rem] tracking-[-0.025em]";

/** What an admin did, without who they are to anyone else. Names only for people still around. */
const DID: Record<string, string> = {
  club_created: "made the club",
  club_changed: "changed the club’s details",
  club_archived: "closed the club",
  club_restored: "opened the club again",
  invite_made: "made an invite link",
  invite_revoked: "turned off an invite link",
  person_approved: "let in",
  person_declined: "said no to",
  person_removed: "removed",
  may_ask_again: "will let this person ask again:",
  role_member: "set as a member:",
  role_leader: "made a leader of",
  role_admin: "made an admin of",
  club_offered: "offered the club to",
  offer_declined: "turned down the offer",
  owner_changed: "took over the club",
};

export async function PeoplePage({ club: c }: { club: Home; me: Me }) {
  if (!atLeast(c.role, "admin")) return <NotHere>Only the owner and admins can see who’s in the club.</NotHere>;
  const list = (state: string) => read<People>("club_people_list", { p_club: c.club.id, p_state: state, p_find: "", p_offset: 0 });
  const [settings, waiting, members, removed, invites] = await Promise.all([read<ClubSettings>("club_settings", { p_slug: c.club.slug }), list("pending"), list("approved"), list("removed"), read<Invite[]>("club_invites_list", { p_club: c.club.id })]);
  const owner = c.role === "owner";
  const admins = members.people.filter((p: Person) => p.role === "admin");
  return (
    <>
      <Head title="People">Only the owner and admins see this page. Members don’t see who else is in the club.</Head>
      <div className="grid gap-14 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
        <div className="min-w-0 space-y-14">
          <section aria-labelledby="waiting">
            <h2 className={H2} id="waiting">
              Asking to join{waiting.total > 0 && ` (${waiting.total})`}
            </h2>
            <Requests club={c.club} first={waiting} key={waiting.people.map((p) => p.ref).join()} />
          </section>
          <section aria-labelledby="invite">
            <h2 className={`${H2} scroll-mt-6`} id="invite">
              Invite links
            </h2>
            <Invites club={c.club} invites={invites} />
          </section>
          <section aria-labelledby="members">
            <h2 className={H2} id="members">
              Members ({members.total})
            </h2>
            <Members club={c.club} first={members} role={c.role} />
          </section>
          {removed.total > 0 && (
            <section aria-labelledby="removed">
              <h2 className={H2} id="removed">
                Removed
              </h2>
              <Removed club={c.club} people={removed.people} />
            </section>
          )}
        </div>
        <div className="min-w-0 space-y-14">
          <section aria-labelledby="details">
            <h2 className={H2} id="details">
              About the club
            </h2>
            <Details settings={settings} />
          </section>
          {owner && (
            <section aria-labelledby="owner">
              <h2 className={H2} id="owner">
                Hand the club on
              </h2>
              <Handover admins={admins} club={c.club} offer={settings.offer} />
            </section>
          )}
          {settings.log.length > 0 && (
            <section aria-labelledby="log">
              <h2 className={H2} id="log">
                What’s been changed
              </h2>
              <ul className="mt-3 max-h-80 divide-y divide-line overflow-y-auto border-line border-y text-[15px]">
                {settings.log.map((l) => (
                  <li className="py-2.5" key={l.at + l.action}>
                    {l.by} {DID[l.action] ?? l.action.replaceAll("_", " ")} {l.action !== "owner_changed" && l.person}
                    <span className="block text-[14px] text-muted-ink" suppressHydrationWarning>
                      {new Date(l.at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {owner && <Ending club={c.club} />}
        </div>
      </div>
    </>
  );
}
