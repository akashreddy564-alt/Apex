"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Area, Button, Confirm, Face, Field, inputClass, Notice } from "@/components/account/ui";
import { ROLES, type ClubRef, type ClubSettings, type Invite, type Person, type Role } from "@/lib/club";
import { count, plural, shortDate } from "@/lib/units";
import { askFor, useDo } from "@/lib/useDo";

import { CopyButton } from "./facts";

export interface People {
  total: number;
  people: Person[];
}

function Who({ p, children }: { p: Person; children?: string }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <Face name={p.display_name} path={null} />
      <div className="min-w-0">
        <p className="break-words font-semibold text-[16px] leading-snug">{p.display_name}</p>
        <p className="break-words text-[14.5px] text-muted-ink">
          @{p.username}
          {children}
        </p>
      </div>
    </div>
  );
}

const Wrong = ({ children }: { children: string | null }) =>
  children && (
    <div className="mt-4">
      <Notice tone="bad">{children}</Notice>
    </div>
  );

/** Fetches the next people without drawing the page again. */
function useMore(club: string, state: string, first: People) {
  const [got, setGot] = useState(first);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);
  async function look(find: string, offset: number) {
    const me = ++turn.current;
    setBusy(true);
    const next = await askFor<People>("club_people_list", { p_club: club, p_state: state, p_find: find.trim().slice(0, 60), p_offset: offset });
    if (me !== turn.current) return;
    setBusy(false);
    setError(next.ok ? null : next.message);
    if (next.ok) setGot((was) => (offset ? { ...next.data, people: [...was.people, ...next.data.people] } : next.data));
  }
  return { ...got, busy, error, look, start: setGot };
}

export function Requests({ club, first }: { club: ClubRef; first: People }) {
  const { run, busy, error } = useDo();
  const more = useMore(club.id, "pending", first);
  const answer = (p: Person, yes: boolean) => run("answer_club_request", { p_club: club.id, p_person: p.user_id, p_yes: yes }, p.user_id + yes);
  if (!more.total) return <p className="mt-2 text-[16px] text-muted-ink">Nobody is waiting.</p>;
  return (
    <>
      <p className="mt-1.5 max-w-[58ch] text-[15px] text-muted-ink leading-relaxed">They picked their own names, so a name alone isn’t proof. Ask them for the code next to it, through a channel your club already uses.</p>
      <Wrong>{error ?? more.error}</Wrong>
      <ul className="mt-3 divide-y divide-line border-line border-y">
        {more.people.map((p) => (
          <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4" key={p.ref}>
            <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
              <Who p={p}>{`, asked ${shortDate(p.asked_at)}`}</Who>
            </div>
            <span className="rounded-lg bg-raised px-2.5 py-1 font-semibold text-[14.5px] tracking-[0.06em]">
              <span className="sr-only">Code </span>
              {p.ref}
            </span>
            <div className="flex gap-2">
              <Button busy={busy === `${p.user_id}true`} disabled={!!busy} onClick={() => void answer(p, true)}>
                Let in<span className="sr-only"> {p.display_name}</span>
              </Button>
              <Button busy={busy === `${p.user_id}false`} disabled={!!busy} look="plain" onClick={() => void answer(p, false)}>
                No<span className="sr-only"> to {p.display_name}</span>
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {more.people.length < more.total && (
        <Button busy={more.busy} className="mt-4" look="plain" onClick={() => void more.look("", more.people.length)}>
          Show more
        </Button>
      )}
    </>
  );
}

const FEW = 12;

export function Members({ club, first, role }: { club: ClubRef; first: People; role: Role }) {
  const more = useMore(club.id, "approved", first);
  const [find, setFind] = useState("");
  const typed = useRef(false);
  // A phone shouldn't have to scroll past fifty people to reach the rest of the page.
  const [all, setAll] = useState(false);
  const few = !all && !find && more.people.length > FEW;
  const shown = few ? more.people.slice(0, FEW) : more.people;
  const { look, start } = more;
  // After a change the page brings a new list. A search is asked again instead.
  const was = useRef(first);
  useEffect(() => {
    if (was.current === first) return;
    was.current = first;
    if (find.trim()) void look(find, 0);
    else start(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the page brings a new list
  }, [first]);
  useEffect(() => {
    if (!typed.current) return;
    const wait = setTimeout(() => void look(find, 0), 280);
    return () => clearTimeout(wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the search changes
  }, [find]);
  return (
    <>
      {(first.total > 12 || find) && (
        <input
          aria-label="Find a member"
          className={`${inputClass} mt-4 max-w-md`}
          maxLength={60}
          onChange={(e) => {
            typed.current = true;
            setFind(e.target.value);
          }}
          placeholder="Name or username"
          type="search"
          value={find}
        />
      )}
      <Wrong>{more.error}</Wrong>
      <ul aria-busy={more.busy} className="mt-3 divide-y divide-line border-line border-y">
        {shown.map((p) => (
          <Member club={club} key={p.ref + p.role} mine={role} p={p} />
        ))}
      </ul>
      {more.people.length === 0 && <p className="mt-3 text-[16px] text-muted-ink">Nobody by that name.</p>}
      {shown.length < more.total && (
        <div className="mt-4 flex items-center gap-4">
          <Button busy={more.busy} look="plain" onClick={() => (few ? setAll(true) : void look(find, more.people.length))}>
            Show more
          </Button>
          <span className="text-[14.5px] text-muted-ink">
            {count(shown.length)} of {count(more.total)}
          </span>
        </div>
      )}
    </>
  );
}

const CAN: Record<"admin" | "leader" | "member", string> = { member: "Sees routes and outings, and answers", leader: "Also adds routes, and plans and closes outings", admin: "Also lets people in and out" };

function Member({ club, p, mine }: { club: ClubRef; p: Person; mine: Role }) {
  const { run, busy, error } = useDo();
  const [open, setOpen] = useState(false);
  const may = p.role !== "owner" && (mine === "owner" || p.role !== "admin");
  const roles = (["member", "leader", ...(mine === "owner" ? ["admin"] : [])] as (keyof typeof CAN)[]).map((r) => r);
  return (
    <li className="py-3.5">
      <div className="flex items-center gap-4">
        <Who p={p}>{p.role === "member" ? "" : `, ${ROLES[p.role].toLowerCase()}`}</Who>
        {may && (
          <Button aria-expanded={open} look="plain" onClick={() => setOpen(!open)}>
            {open ? "Done" : "Change"}
            <span className="sr-only"> {p.display_name}</span>
          </Button>
        )}
      </div>
      {open && (
        <div className="mt-4 mb-2 rounded-2xl bg-white p-4 ring-1 ring-line">
          <fieldset disabled={!!busy}>
            <legend className="font-semibold text-[15px]">Role</legend>
            <div className="mt-1">
              {roles.map((r) => (
                <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-[15px]" key={r}>
                  <input checked={p.role === r} className="mt-1 size-[18px] accent-forest" name={`role-${p.ref}`} onChange={() => void run("set_club_role", { p_club: club.id, p_person: p.user_id, p_role: r })} type="radio" />
                  <span>
                    <span className="font-semibold">{ROLES[r]}</span>
                    <span className="block text-muted-ink">{CAN[r]}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="mt-3 border-line border-t pt-4">
            <Confirm ask={`${p.display_name} loses access right away, and can’t ask to join again unless you allow it. They aren’t told.`} onYes={async () => void (await run("remove_from_club", { p_club: club.id, p_person: p.user_id }))} yes="Remove">
              Remove from the club
            </Confirm>
          </div>
          <Wrong>{error}</Wrong>
        </div>
      )}
    </li>
  );
}

export function Removed({ club, people }: { club: ClubRef; people: Person[] }) {
  const { run, busy, error } = useDo();
  return (
    <>
      <Wrong>{error}</Wrong>
      <ul className="mt-3 divide-y divide-line border-line border-y">
        {people.map((p) => (
          <li className="flex flex-wrap items-center gap-4 py-3.5" key={p.ref}>
            <Who p={p}>{""}</Who>
            {p.may_ask ? (
              <span className="text-[14.5px] text-muted-ink">May ask again</span>
            ) : (
              <Button busy={busy === p.user_id} disabled={!!busy} look="plain" onClick={() => void run("let_ask_again", { p_club: club.id, p_person: p.user_id }, p.user_id)}>
                Let them ask again
              </Button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

export function Invites({ club, invites }: { club: ClubRef; invites: Invite[] }) {
  const { run, busy, error } = useDo();
  const [label, setLabel] = useState("");
  const [days, setDays] = useState("14");
  // Held here only while this page is open. Apex keeps a fingerprint of it, so it can't be shown again.
  const [link, setLink] = useState<string | null>(null);
  const live = invites.filter((i) => i.state === "live");
  const over = invites.filter((i) => i.state !== "live");
  return (
    <>
      <p className="mt-1.5 max-w-[56ch] text-[15px] text-muted-ink leading-relaxed">A link lets someone ask. It doesn’t let them in: you still say yes to each person, and they don’t see the club’s name until you do.</p>
      {link ? (
        <div className="mt-4 rounded-2xl bg-white p-5 ring-2 ring-forest" role="status">
          <p className="font-semibold text-[16px]">Copy this now. It won’t be shown again.</p>
          <input aria-label="Invite link" className={`${inputClass} mt-3 text-[15px]`} onFocus={(e) => e.target.select()} readOnly value={link} />
          <div className="mt-3 flex gap-3">
            <CopyButton text={link}>Copy the link</CopyButton>
            <Button look="plain" onClick={() => setLink(null)}>
              Done
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="mt-4 space-y-4"
          onSubmit={async (e: FormEvent) => {
            e.preventDefault();
            const got = await run<string>("create_club_invite", { p_club: club.id, p_label: label, p_days: Number(days) }, "make");
            if (!got.ok) return;
            setLink(`${window.location.origin}/clubs/join#${got.data}`);
            setLabel("");
          }}
        >
          <Field hint="So you can tell links apart. Only admins see it." id="label" label="What’s it for? (optional)" maxLength={60} onChange={(e) => setLabel(e.target.value)} placeholder="January newsletter" value={label} />
          <div>
            <label className="block font-semibold text-[15px]" htmlFor="days">
              Works for
            </label>
            <select className={`${inputClass} mt-2 max-w-52`} id="days" onChange={(e) => setDays(e.target.value)} value={days}>
              <option value="7">7 days</option>
              <option value="14">14 days</option>
              <option value="30">30 days</option>
            </select>
          </div>
          <Button busy={busy === "make"} disabled={!!busy} type="submit">
            Make a link
          </Button>
        </form>
      )}
      <Wrong>{error}</Wrong>
      {live.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-line border-y">
          {live.map((i) => (
            <li className="flex items-center justify-between gap-4 py-3" key={i.id}>
              <div className="min-w-0">
                <p className="break-words font-semibold text-[15.5px]">{i.label || "No name"}</p>
                <p className="text-[14.5px] text-muted-ink">
                  Works until {shortDate(i.expires_at)}, {plural(i.asked, "person", "people")} asked
                </p>
              </div>
              <Button busy={busy === i.id} className="shrink-0" disabled={!!busy} look="plain" onClick={() => void run("revoke_club_invite", { p_club: club.id, p_invite: i.id }, i.id)}>
                Turn off
              </Button>
            </li>
          ))}
        </ul>
      )}
      {over.length > 0 && <p className="mt-3 text-[14.5px] text-muted-ink">{plural(over.length, "older link")} no longer work{over.length === 1 ? "s" : ""}.</p>}
    </>
  );
}

export function Zone({ id, value, onChange }: { id: string; value: string; onChange: (z: string) => void }) {
  const [zones] = useState(() => {
    const all = Intl.supportedValuesOf("timeZone");
    return all.includes(value) ? all : [value, ...all];
  });
  return (
    <div>
      <label className="block font-semibold text-[15px]" htmlFor={id}>
        Time zone
      </label>
      <p className="mt-1 text-[14px] text-muted-ink">Decides which day it is for the club.</p>
      <select className={`${inputClass} mt-2`} id={id} onChange={(e) => onChange(e.target.value)} suppressHydrationWarning value={value}>
        {zones.map((z) => (
          <option key={z} value={z}>
            {z.replaceAll("_", " ")}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Details({ settings: s }: { settings: ClubSettings }) {
  const { run, busy, error } = useDo();
  const [d, setD] = useState({ name: s.name, region: s.region, about: s.about, time_zone: s.time_zone });
  const [saved, setSaved] = useState(false);
  const set = (more: Partial<typeof d>) => {
    setSaved(false);
    setD({ ...d, ...more });
  };
  return (
    <form
      className="mt-4 space-y-5"
      onSubmit={async (e: FormEvent) => {
        e.preventDefault();
        setSaved((await run("update_club", { p_club: s.id, p: d })).ok);
      }}
    >
      <Field id="club-name" label="Name" maxLength={80} onChange={(e) => set({ name: e.target.value })} value={d.name} />
      <Field id="club-region" label="Where you hike" maxLength={80} onChange={(e) => set({ region: e.target.value })} value={d.region} />
      <Area hint="Only members see it." id="club-about" label="About (optional)" maxLength={600} onChange={(e) => set({ about: e.target.value })} value={d.about} />
      <Zone id="club-zone" onChange={(time_zone) => set({ time_zone })} value={d.time_zone} />
      <Wrong>{error}</Wrong>
      <div className="flex items-center gap-4">
        <Button busy={!!busy} disabled={d.name.trim().length < 2} type="submit">
          Save
        </Button>
        <span className="text-[15px]" role="status">
          {saved && "Saved."}
        </span>
      </div>
    </form>
  );
}

export function Handover({ club, admins, offer }: { club: ClubRef; admins: Person[]; offer: ClubSettings["offer"] }) {
  const { run, busy, error } = useDo();
  const [to, setTo] = useState("");
  if (offer)
    return (
      <div className="mt-3">
        <p className="text-[16px] leading-relaxed">
          You offered the club to {offer.name}. They have until {shortDate(offer.expires_at)} to say yes. Until then it’s yours.
        </p>
        <Button busy={!!busy} className="mt-4" look="plain" onClick={() => void run("offer_club", { p_club: club.id, p_person: null })}>
          Take the offer back
        </Button>
        <Wrong>{error}</Wrong>
      </div>
    );
  const person = admins.find((a) => a.user_id === to);
  return (
    <div className="mt-2">
      <p className="max-w-[56ch] text-[15px] text-muted-ink leading-relaxed">{admins.length ? "Pick one of the admins. Nothing changes until they say yes, and you stay on as an admin. If you delete your account without handing it on, the club closes." : "Make someone an admin first, then you can offer them the club. If you delete your account without handing it on, the club closes."}</p>
      {admins.length > 0 && (
        <div className="mt-4 space-y-4">
          <select aria-label="Who to" className={inputClass} onChange={(e) => setTo(e.target.value)} value={to}>
            <option value="">Pick an admin</option>
            {admins.map((a) => (
              <option key={a.user_id} value={a.user_id}>
                {a.display_name} (@{a.username})
              </option>
            ))}
          </select>
          {person && (
            <Confirm ask={`${person.display_name} (@${person.username}) is asked to take over. They have 14 days to answer.`} onYes={async () => void (await run("offer_club", { p_club: club.id, p_person: to }))} yes="Offer it">
              Offer the club
            </Confirm>
          )}
        </div>
      )}
      <Wrong>{error}</Wrong>
    </div>
  );
}

export function Ending({ club }: { club: ClubRef }) {
  const { run, error } = useDo();
  const router = useRouter();
  return (
    <div className="border-line border-t pt-6">
      <Confirm
        ask="Members lose sight of it right away. Nothing is deleted, and you can open it again from your clubs page."
        onYes={async () => {
          if ((await run("archive_club", { p_club: club.id })).ok) router.replace("/clubs");
        }}
        yes="Close the club"
      >
        Close this club
      </Confirm>
      <Wrong>{error}</Wrong>
    </div>
  );
}
