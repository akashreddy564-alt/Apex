import { Face } from "@/components/account/ui";
import { LeaveClub } from "@/components/club/home-bits";
import { ROLES, type Role } from "@/lib/club";
import { read, type Me } from "@/lib/server/apex";

import { DeleteAccount, Download, Out, Profile, Units } from "./settings-bits";

const H2 = "font-display font-bold text-[1.5rem] tracking-[-0.025em]";

/** Leaving, downloading, signing out and deleting all keep working while clubs are switched off. */
export async function Settings({ me }: { me: Me }) {
  const data = await read<{ memberships: { state: string; role: Role; club: string | null; club_id: string | null }[] }>("my_club_data");
  const clubs = data.memberships.filter((m) => m.state === "approved" && m.club_id);
  return (
    <div className="space-y-12">
      <section aria-labelledby="you">
        <h2 className="sr-only" id="you">
          You
        </h2>
        <div className="mb-6 flex items-center gap-4">
          <Face className="size-14 text-[18px]" name={me.profile.display_name} path={me.profile.avatar_path} />
          <div className="min-w-0">
            <p className="break-words font-semibold text-[18px]">{me.profile.display_name}</p>
            <p className="break-all text-[15px] text-muted-ink">{me.email}</p>
          </div>
        </div>
        <Profile name={me.profile.display_name} username={me.profile.username} />
      </section>
      <section aria-labelledby="units">
        <h2 className={H2} id="units">
          Units
        </h2>
        <Units />
      </section>
      <section aria-labelledby="clubs">
        <h2 className={H2} id="clubs">
          Your clubs
        </h2>
        {clubs.length === 0 && <p className="mt-2 text-[16px] text-muted-ink">You’re not in one.</p>}
        <div className="mt-4 space-y-6">
          {clubs.map((c) =>
            c.role === "owner" ? (
              <p className="border-line border-t pt-6 text-[16px]" key={c.club_id}>
                You own {c.club}. Hand it on or close it from its People page before you leave.
              </p>
            ) : (
              <div key={c.club_id}>
                <p className="mb-3 text-[16px]">
                  <strong className="font-semibold">{c.club}</strong>, {ROLES[c.role].toLowerCase()}
                </p>
                <LeaveClub id={c.club_id!} name={c.club!} />
              </div>
            ),
          )}
        </div>
      </section>
      <section aria-labelledby="data">
        <h2 className={H2} id="data">
          Your club data
        </h2>
        <p className="mt-2 max-w-[58ch] text-[16px] text-muted-ink leading-relaxed">Your clubs, answers, imports, saved searches and saved routes, as one file. The app has a separate export for hikes you recorded there.</p>
        <Download />
      </section>
      <section aria-labelledby="out">
        <h2 className={H2} id="out">
          Sign out
        </h2>
        <Out />
      </section>
      <section aria-labelledby="gone" className="border-line border-t pt-8">
        <h2 className={H2} id="gone">
          Delete your account
        </h2>
        <DeleteAccount />
      </section>
    </div>
  );
}
