"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { Confirm } from "@/components/club/invite";
import { ShareForm } from "@/components/club/share-form";
import { displayNameProblem, normalizeUsername, usernameProblem } from "@/lib/account";
import { fromShare, myClubs, toShare, type MyClub, type Share, type ShareChoice } from "@/lib/clubs";
import { dropPicturesOfLast } from "@/lib/picture";
import { PROFILE_COLUMNS, useAccount, type Profile } from "@/lib/session";
import { plain, rpc, supabase } from "@/lib/supabase";
import { setUnits, useUnits } from "@/lib/units";
import { useLoad } from "@/lib/useLoad";

import { Bones, Button, Field, Notice, Tabs } from "./ui";

export function Settings() {
  return (
    <div className="space-y-14">
      <Sharing />
      <You />
      <Measures />
      <Leave />
    </div>
  );
}

const Title = ({ children }: { children: string }) => <h2 className="font-display font-bold text-[1.6rem] tracking-[-0.025em]">{children}</h2>;

function Sharing() {
  const { profile } = useAccount();
  const got = useLoad(`shares:${profile?.id}`, async () => {
    const [clubs, shares] = await Promise.all([myClubs(), supabase().from("club_shares").select("*")]);
    if (shares.error) throw shares.error;
    return { clubs: clubs.filter((c) => c.status === "member"), shares: shares.data as (Share & { club_id: string })[] };
  });
  // The browser looks for #club before the list has loaded.
  useEffect(() => {
    if (got.data && window.location.hash) document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView();
  }, [got.data]);
  return (
    <section>
      <Title>What clubs see</Title>
      {got.loading ? (
        <Bones className="mt-5" rows={3} />
      ) : !got.data ? (
        <div className="mt-5">
          <Notice action={<Button look="plain" onClick={got.reload}>Try again</Button>} tone="bad">
            {got.error}
          </Notice>
        </div>
      ) : got.data.clubs.length === 0 ? (
        <p className="mt-2 text-muted-ink leading-relaxed">
          You’re not in a club yet.{" "}
          <Link className="underline underline-offset-4" href="/clubs">
            Go to clubs
          </Link>
        </p>
      ) : (
        <div className="mt-5 space-y-10">
          {got.data.clubs.map((c) => (
            <ClubSharing club={c} key={c.id} reload={got.reload} share={got.data!.shares.find((s) => s.club_id === c.id)} />
          ))}
        </div>
      )}
    </section>
  );
}

function ClubSharing({ club, share, reload }: { club: MyClub; share?: Share; reload: () => void }) {
  const [choice, setChoice] = useState<ShareChoice>(fromShare(share));
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const changed = JSON.stringify(choice) !== JSON.stringify(fromShare(share));
  async function save() {
    setBusy(true);
    try {
      await rpc("set_club_share", { p_club: club.id, p_share: toShare(choice) });
      setSaid({ tone: "good", text: `Saved. ${club.name} sees only what you chose.` });
      reload();
    } catch (e) {
      setSaid({ tone: "bad", text: plain(e) });
    }
    setBusy(false);
  }
  return (
    <div className="scroll-mt-6 border-line border-t pt-6" id={club.slug}>
      <h3 className="mb-4 break-words font-semibold text-[1.15rem]">
        <Link className="underline underline-offset-4" href={`/clubs/${club.slug}`}>
          {club.name}
        </Link>
      </h3>
      <ShareForm
        club={club.name}
        name={club.slug}
        onChange={(c) => {
          setSaid(null);
          setChoice(c);
        }}
        value={choice}
      />
      {said && (
        <div className="mt-4">
          <Notice tone={said.tone}>{said.text}</Notice>
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        <Button busy={busy} disabled={!changed} onClick={save}>
          {busy ? "Saving…" : "Save changes"}
        </Button>
        <Confirm
          ask={`Your hikes leave ${club.name}’s totals. ${club.role === "owner" ? "Another member becomes the owner, or the club is deleted if you’re the only one. " : ""}You keep all your hikes.`}
          onYes={async () => {
            try {
              await dropPicturesOfLast([club]);
              await rpc("leave_club", { p_club: club.id });
              reload();
            } catch (e) {
              setSaid({ tone: "bad", text: plain(e) });
            }
          }}
          yes="Leave the club"
        >
          Leave the club
        </Confirm>
      </div>
    </div>
  );
}

function You() {
  const { profile, setProfile, session } = useAccount();
  const [name, setName] = useState(profile!.display_name);
  const [username, setUsername] = useState(profile!.username);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ name?: string | null; username?: string | null; all?: string }>({});
  const [saved, setSaved] = useState(false);
  async function save(e: FormEvent) {
    e.preventDefault();
    setSaved(false);
    const next = { name: displayNameProblem(name), username: usernameProblem(username) };
    setErrors(next);
    if (next.name || next.username) return;
    setBusy(true);
    const { data, error } = await supabase()
      .from("profiles")
      .update({ display_name: name.trim(), username: normalizeUsername(username), updated_at: new Date().toISOString() })
      .eq("id", profile!.id)
      .select(PROFILE_COLUMNS)
      .single();
    setBusy(false);
    if (error) return setErrors(error.code === "23505" ? { username: "That username is taken. Try another." } : { all: plain(error) });
    setProfile(data as Profile);
    setSaved(true);
  }
  return (
    <section>
      <Title>You</Title>
      <p className="mt-1 break-all text-[15px] text-muted-ink">Signed in as {session?.user.email}</p>
      <form className="mt-5 max-w-md space-y-5" noValidate onSubmit={save}>
        <Field autoComplete="name" error={errors.name} id="name" label="Name" maxLength={40} onChange={(e) => setName(e.target.value)} value={name} />
        <Field autoCapitalize="none" autoComplete="username" error={errors.username} id="username" label="Username" maxLength={21} onChange={(e) => setUsername(e.target.value)} spellCheck={false} value={username} />
        {errors.all && <Notice tone="bad">{errors.all}</Notice>}
        {saved && <Notice tone="good">Saved.</Notice>}
        <Button busy={busy} type="submit">
          {busy ? "Saving…" : "Save changes"}
        </Button>
      </form>
    </section>
  );
}

function Measures() {
  const units = useUnits();
  return (
    <section>
      <Title>Units</Title>
      <div className="mt-3">
        <Tabs label="Units" onChange={setUnits} options={[{ id: "mi", label: "Miles and feet" }, { id: "km", label: "Kilometers and meters" }]} value={units} />
      </div>
    </section>
  );
}

/** The database can't delete stored files itself, so pictures go first, as in the app. */
async function deletePictures(uid: string) {
  for (const name of ["avatars", "hike-photos"]) {
    const bucket = supabase().storage.from(name);
    for (;;) {
      const { data, error } = await bucket.list(uid, { limit: 100 });
      if (error) throw error;
      const paths = (data ?? []).filter((f) => f.id).map((f) => `${uid}/${f.name}`);
      if (!paths.length) break;
      const removed = await bucket.remove(paths);
      if (removed.error) throw removed.error;
      // Nothing went: stop, or this would go round forever.
      if (!removed.data?.length) throw new Error("photos stayed");
    }
  }
}

function Leave() {
  const { session } = useAccount();
  const providers: unknown = session?.user.app_metadata?.providers;
  const apple = Array.isArray(providers) && providers.includes("apple");
  const [error, setError] = useState<string | null>(null);
  return (
    <section>
      <Title>Account</Title>
      {error && (
        <div className="mt-4">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        <Button look="plain" onClick={() => void supabase().auth.signOut({ scope: "local" })}>
          Sign out
        </Button>
        {apple ? (
          <p className="basis-full text-[15px] text-muted-ink leading-relaxed">To delete your account, open Apex on your iPhone and go to Account. It also has to disconnect Sign in with Apple, which can’t be done here.</p>
        ) : (
        <Confirm
          ask="Your account, hikes, rankings, photos and imports are deleted here and in the Apex app. This can’t be undone."
          onYes={async () => {
            try {
              await dropPicturesOfLast(await myClubs());
              await deletePictures(session!.user.id);
              await rpc("delete_own_account");
              await supabase().auth.signOut({ scope: "local" });
            } catch (e) {
              setError(plain(e));
            }
          }}
          yes="Delete my account for good"
        >
          Delete my account
        </Confirm>
        )}
      </div>
    </section>
  );
}
