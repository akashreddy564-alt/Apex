"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";

import { Bones, Button, buttonClass, Choice, Face, Field, inputClass, Notice } from "@/components/account/ui";
import { clubPage, type ClubFacts, type Role } from "@/lib/clubs";
import { dropClubPicture, putClubPicture } from "@/lib/picture";
import { pictureUrl, plain, rpc } from "@/lib/supabase";
import { plural, shortDate } from "@/lib/units";
import { useLoad } from "@/lib/useLoad";

import { Confirm, InviteLink } from "./invite";

interface Person {
  user_id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  role: Role;
  is_me: boolean;
}
interface Waiting {
  user_id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  note: string;
}
interface Invite {
  id: string;
  code: string;
  label: string;
  expires_at: string | null;
  revoked: boolean;
  joined: number;
}

export function Manage({ slug }: { slug: string }) {
  const [letIn, setLetIn] = useState(0);
  const page = useLoad(slug, () => clubPage(slug, "month"));
  if (page.loading) return <Bones />;
  if (!page.data && page.error)
    return (
      <Notice action={<Button look="plain" onClick={page.reload}>Try again</Button>} tone="bad">
        {page.error}
      </Notice>
    );
  const role = page.data?.role;
  if (!page.data || (role !== "owner" && role !== "admin"))
    return (
      <Notice action={<Link className={buttonClass("plain")} href={`/clubs/${slug}`}>Go to the club</Link>}>Only the club’s owner and admins can manage it.</Notice>
    );
  const { club } = page.data;
  return (
    <div className="space-y-14">
      <p className="-mt-5 text-[1.06rem]">
        <Link className="font-semibold underline underline-offset-4" href={`/clubs/${slug}`}>
          {club.name}
        </Link>
      </p>
      <Requests club={club.id} onLetIn={() => setLetIn((n) => n + 1)} />
      <Invites club={club} />
      <People club={club.id} key={letIn} owner={role === "owner"} />
      <Details club={club} reload={page.reload} />
      {role === "owner" && <End club={club} />}
    </div>
  );
}

function Part({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <h2 className="font-display font-bold text-[1.6rem] tracking-[-0.025em]">{title}</h2>
      {note && <p className="mt-1 max-w-[58ch] text-[15px] text-muted-ink leading-relaxed">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Requests({ club, onLetIn }: { club: string; onLetIn: () => void }) {
  const list = useLoad(club, () => rpc<Waiting[]>("club_waiting", { p_club: club }));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!list.data?.length) return null;
  async function answer(person: string, yes: boolean) {
    setBusy(person);
    setError(null);
    try {
      await rpc("answer_club_request", { p_club: club, p_person: person, p_yes: yes });
      list.reload();
      if (yes) onLetIn();
    } catch (e) {
      setError(plain(e));
    }
    setBusy(null);
  }
  return (
    <Part note="Saying no is quiet: they aren’t told." title={`${plural(list.data.length, "person", "people")} asked to join`}>
      {error && <Notice tone="bad">{error}</Notice>}
      <ul className="border-line border-t">
        {list.data.map((p) => (
          <li className="flex flex-wrap items-center gap-x-4 gap-y-3 border-line border-b py-4" key={p.user_id}>
            <Face name={p.display_name} path={p.avatar_path} />
            <div className="min-w-0 flex-1 basis-52">
              <p className="break-words font-semibold">
                {p.display_name} <span className="font-normal text-muted-ink">@{p.username}</span>
              </p>
              {p.note && <p className="mt-0.5 break-words text-[15px] text-muted-ink">{p.note}</p>}
            </div>
            <div className="flex gap-2">
              <Button aria-label={`Let ${p.display_name} in`} busy={busy === p.user_id} onClick={() => answer(p.user_id, true)}>
                Let in
              </Button>
              <Button aria-label={`Say no to ${p.display_name}`} disabled={busy === p.user_id} look="plain" onClick={() => answer(p.user_id, false)}>
                No
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Part>
  );
}

function Invites({ club }: { club: ClubFacts }) {
  const list = useLoad(club.id, () => rpc<Invite[]>("club_invites_list", { p_club: club.id }));
  const [label, setLabel] = useState("");
  const [days, setDays] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const works = (i: Invite) => !i.revoked && (!i.expires_at || new Date(i.expires_at) > new Date());
  const live = (list.data ?? []).filter(works);
  const gone = (list.data ?? []).filter((i) => !works(i));

  async function make(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await rpc("create_club_invite", { p_club: club.id, p_label: label, p_days: days || null });
      setLabel("");
      list.reload();
    } catch (err) {
      setError(plain(err));
    }
    setBusy(false);
  }

  return (
    <Part note="Anyone who opens a link can join straight away, so share it only with your club. Turn a link off any time." title="Invite links">
      {list.loading && <Bones rows={2} />}
      {live.map((i) => (
        <div className="border-line border-t py-6 first:pt-0 first:[border-top:0]" key={i.id}>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
            <h3 className="break-words font-semibold text-[17px]">{i.label || "Invite link"}</h3>
            <p className="text-[14px] text-muted-ink">
              {i.joined ? `${plural(i.joined, "person", "people")} joined` : "Nobody has used it yet"}
              {i.expires_at && `, works until ${shortDate(i.expires_at)}`}
            </p>
          </div>
          <InviteLink club={club.name} code={i.code} />
          <div className="mt-3">
            <Confirm
              ask="The link stops working for anyone who hasn’t joined yet. People already in the club stay."
              onYes={async () => {
                try {
                  await rpc("revoke_club_invite", { p_invite: i.id });
                  list.reload();
                } catch (e) {
                  setError(plain(e));
                }
              }}
              yes="Turn it off"
            >
              Turn this link off
            </Confirm>
          </div>
        </div>
      ))}
      <form className="flex flex-wrap items-end gap-3 border-line border-t pt-6" onSubmit={make}>
        <div className="min-w-0 flex-1 basis-56">
          <Field hint="Only admins see it. It shows which link people used." id="label" label="Name a new link (optional)" maxLength={40} onChange={(e) => setLabel(e.target.value)} value={label} />
        </div>
        <div className="basis-40">
          <label className="block font-semibold text-[15px]" htmlFor="days">
            Works for
          </label>
          <select className={`${inputClass} mt-2`} id="days" onChange={(e) => setDays(Number(e.target.value))} value={days}>
            <option value={0}>As long as it’s on</option>
            <option value={1}>1 day</option>
            <option value={7}>1 week</option>
            <option value={30}>30 days</option>
          </select>
        </div>
        <Button busy={busy} className="min-h-12" look={live.length ? "plain" : "main"} type="submit">
          {busy ? "Making it…" : "Make a link"}
        </Button>
      </form>
      {error && (
        <div className="mt-4">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}
      {gone.length > 0 && (
        <p className="mt-5 text-[14px] text-muted-ink">
          Off or expired: {gone.map((i) => `${i.label || i.code} (${i.joined} joined)`).join(", ")}
        </p>
      )}
    </Part>
  );
}

const PAGE = 500;
async function everyone(club: string): Promise<Person[]> {
  const people: Person[] = [];
  for (;;) {
    const some = await rpc<Person[]>("club_people", { p_club: club, p_offset: people.length });
    people.push(...some);
    if (some.length < PAGE) return people;
  }
}

function People({ club, owner }: { club: string; owner: boolean }) {
  const list = useLoad(club, () => everyone(club));
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  async function run(name: string, args: Record<string, unknown>) {
    setError(null);
    try {
      await rpc(name, { p_club: club, ...args });
      setOpen(null);
      list.reload();
    } catch (e) {
      setError(plain(e));
    }
  }
  const people = list.data ?? [];
  return (
    <Part title={list.data ? plural(people.length, "member") : "Members"}>
      {list.loading && <Bones />}
      {error && <Notice tone="bad">{error}</Notice>}
      <ul className="border-line border-t">
        {people.slice(0, all ? undefined : 12).map((p) => {
          const mayRemove = !p.is_me && (p.role === "member" || (owner && p.role === "admin"));
          return (
            <li className="border-line border-b py-3" key={p.user_id}>
              <div className="flex items-center gap-3">
                <Face name={p.display_name} path={p.avatar_path} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {p.display_name}
                    {p.is_me && <span className="font-normal text-muted-ink"> (you)</span>}
                  </p>
                  <p className="truncate text-[14px] text-muted-ink">
                    @{p.username}
                    {p.role !== "member" && `, ${p.role}`}
                  </p>
                </div>
                {(mayRemove || (owner && !p.is_me)) && (
                  <Button aria-expanded={open === p.user_id} aria-label={`Change ${p.display_name}`} look="plain" onClick={() => setOpen(open === p.user_id ? null : p.user_id)}>
                    Change
                  </Button>
                )}
              </div>
              {open === p.user_id && (
                <div className="mt-3 flex flex-wrap gap-2 sm:pl-13">
                  {owner && (
                    <Button look="plain" onClick={() => run("set_club_role", { p_person: p.user_id, p_role: p.role === "admin" ? "member" : "admin" })}>
                      {p.role === "admin" ? "Stop being an admin" : "Make an admin"}
                    </Button>
                  )}
                  {owner && (
                    <Confirm ask={`${p.display_name} becomes the owner and you become an admin. Only they can hand it back.`} onYes={() => run("set_club_role", { p_person: p.user_id, p_role: "owner" })} yes="Hand over the club">
                      Make the owner
                    </Confirm>
                  )}
                  {mayRemove && (
                    <Confirm ask={`${p.display_name} leaves the club, their hikes leave its totals, and they can’t join again.`} onYes={() => run("remove_from_club", { p_person: p.user_id })} yes="Remove them">
                      Remove from the club
                    </Confirm>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {people.length > 12 && !all && (
        <Button className="mt-4" look="plain" onClick={() => setAll(true)}>
          Show all {people.length}
        </Button>
      )}
    </Part>
  );
}

function Details({ club, reload }: { club: ClubFacts; reload: () => void }) {
  const [form, setForm] = useState({
    name: club.name,
    region: club.region,
    description: club.description ?? "",
    website: club.website ?? "",
    visibility: club.visibility,
    joining: club.joining,
  });
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const set = (part: Partial<typeof form>) => {
    setSaid(null);
    setForm((f) => ({ ...f, ...part }));
  };

  async function save(e: FormEvent) {
    e.preventDefault();
    if (form.name.trim().length < 2) return setSaid({ tone: "bad", text: "Give the club a name." });
    const website = form.website.trim() && !/^https?:\/\//i.test(form.website.trim()) ? `https://${form.website.trim()}` : form.website.trim();
    if (website && !/^https?:\/\/[^\s<>"]+\.[^\s<>"]{2,}$/.test(website)) return setSaid({ tone: "bad", text: "That website address doesn’t look right." });
    setBusy(true);
    try {
      await rpc("update_club", { p_club: club.id, p: { ...form, website } });
      setForm((f) => ({ ...f, website }));
      setSaid({ tone: "good", text: "Saved." });
      reload();
    } catch (err) {
      setSaid({ tone: "bad", text: plain(err) });
    }
    setBusy(false);
  }

  return (
    <Part title="Club page">
      <div className="mb-8 grid gap-6 sm:grid-cols-2">
        <Picture club={club} kind="cover" reload={reload} />
        <Picture club={club} kind="logo" reload={reload} />
      </div>
      <form className="space-y-6" noValidate onSubmit={save}>
        <Field id="club-name" label="Name" maxLength={80} onChange={(e) => set({ name: e.target.value })} value={form.name} />
        <Field id="club-region" label="Where you hike" maxLength={80} onChange={(e) => set({ region: e.target.value })} value={form.region} />
        <Field id="club-about" label="About">
          <textarea className={inputClass} id="club-about" maxLength={600} onChange={(e) => set({ description: e.target.value })} rows={4} value={form.description} />
        </Field>
        <Field autoCapitalize="none" id="club-site" inputMode="url" label="Website" maxLength={200} onChange={(e) => set({ website: e.target.value })} value={form.website} />
        <fieldset>
          <legend className="font-semibold text-[17px]">Who can see the page</legend>
          <div className="mt-2 border-line border-y">
            <Choice checked={form.visibility === "private"} name="visibility" onChange={() => set({ visibility: "private" })} title="Members only" value="private">
              Everyone else sees the club’s name, where it hikes and how to join.
            </Choice>
            <Choice checked={form.visibility === "public"} name="visibility" onChange={() => set({ visibility: "public" })} title="Anyone" value="public">
              Visitors see the about text, totals and trails, once enough people share. Never names, the leaderboard or single hikes.
            </Choice>
          </div>
        </fieldset>
        <fieldset>
          <legend className="font-semibold text-[17px]">Who can join without a link</legend>
          <div className="mt-2 border-line border-y">
            <Choice checked={form.joining === "approval"} name="joining" onChange={() => set({ joining: "approval" })} title="Anyone can ask" value="approval">
              You let each person in.
            </Choice>
            <Choice checked={form.joining === "invite"} name="joining" onChange={() => set({ joining: "invite" })} title="No one" value="invite">
              Invite links are the only way in.
            </Choice>
            <Choice checked={form.joining === "open"} name="joining" onChange={() => set({ joining: "open" })} title="Anyone, straight away" value="open" />
          </div>
        </fieldset>
        {said && <Notice tone={said.tone}>{said.text}</Notice>}
        <Button busy={busy} type="submit">
          {busy ? "Saving…" : "Save changes"}
        </Button>
      </form>
    </Part>
  );
}

function Picture({ club, kind, reload }: { club: ClubFacts; kind: "logo" | "cover"; reload: () => void }) {
  const path = kind === "logo" ? club.logo_path : club.cover_path;
  const src = pictureUrl("club-images", path);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(next: string | null) {
    await rpc("update_club", { p_club: club.id, p: { [`${kind}_path`]: next ?? "" } });
    await dropClubPicture(path);
    reload();
  }
  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const got = await putClubPicture(club.id, file, kind);
      if ("problem" in got) setError(got.problem);
      else await save(got.path);
    } catch (e) {
      setError(plain(e));
    }
    setBusy(false);
  }
  return (
    <div>
      <p className="font-semibold text-[15px]">{kind === "logo" ? "Logo" : "Cover photo"}</p>
      <div className="mt-2 flex h-32 items-center justify-center overflow-hidden rounded-lg bg-raised text-[14px] text-muted-ink">
        {/* eslint-disable-next-line @next/next/no-img-element -- resized before upload */}
        {src ? <img alt={kind === "logo" ? "The club’s logo" : "The club’s cover"} className={kind === "logo" ? "h-full object-contain" : "size-full object-cover"} src={src} /> : kind === "logo" ? "No logo" : "A map drawing, until you add a photo"}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <label className={buttonClass("plain", "cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-climb")}>
          {busy ? "Adding…" : src ? "Replace" : "Add"}
          <input accept="image/*" className="sr-only" disabled={busy} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} type="file" />
        </label>
        {src && (
          <Button disabled={busy} look="plain" onClick={() => void save(null).catch((e) => setError(plain(e)))}>
            Remove
          </Button>
        )}
      </div>
      {error && <p className="mt-2 font-medium text-[14px] text-d5" role="alert">{error}</p>}
    </div>
  );
}

function End({ club }: { club: ClubFacts }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <Part note="Hikes people recorded or imported, and their accounts, stay. The club, its page, its links and the club hikes people confirmed go for good." title="Delete the club">
      {error && <Notice tone="bad">{error}</Notice>}
      <Confirm
        ask={`Delete ${club.name}? This can’t be undone.`}
        onYes={async () => {
          try {
            // Pictures first: afterwards nobody is allowed to remove them.
            await dropClubPicture(club.logo_path);
            await dropClubPicture(club.cover_path);
            await rpc("delete_club", { p_club: club.id });
            router.push("/clubs");
          } catch (e) {
            setError(plain(e));
          }
        }}
        yes="Delete it for good"
      >
        Delete the club
      </Confirm>
    </Part>
  );
}
