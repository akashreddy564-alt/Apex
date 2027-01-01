"use client";

import { useState, type FormEvent } from "react";

import { leaving } from "@/lib/leaving";
import { deleteAccount, saveProfile, signOut, type Wrong } from "@/app/(clubs)/actions";
import { Button, Confirm, Field, Notice, Tabs } from "@/components/account/ui";
import { plain } from "@/lib/plain";
import { setUnits, useUnits } from "@/lib/units";
import { askFor } from "@/lib/useDo";

export function Profile({ name: n, username: un }: { name: string; username: string }) {
  const [name, setName] = useState(n);
  const [username, setUsername] = useState(un);
  const [wrong, setWrong] = useState<Wrong>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <form
      className="space-y-5"
      noValidate
      onChange={() => setSaved(false)}
      onSubmit={async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        try {
          const done = await saveProfile({ name, username });
          setWrong(done.wrong);
          setSaved(done.ok);
        } catch (err) {
          setWrong({ all: plain(err) });
        }
        setBusy(false);
      }}
    >
      <Field autoComplete="name" error={wrong.name} id="name" label="Name" maxLength={40} onChange={(e) => setName(e.target.value)} value={name} />
      <Field autoCapitalize="none" autoComplete="username" error={wrong.username} hint="Both show in the app too." id="username" label="Username" maxLength={21} onChange={(e) => setUsername(e.target.value)} spellCheck={false} value={username} />
      {wrong.all && <Notice tone="bad">{wrong.all}</Notice>}
      <div className="flex items-center gap-4">
        <Button busy={busy} disabled={name === n && username === un} type="submit">
          Save
        </Button>
        <span className="text-[15px]" role="status">
          {saved && "Saved."}
        </span>
      </div>
    </form>
  );
}

export function Units() {
  const u = useUnits();
  return (
    <div className="mt-3">
      <Tabs label="Units" onChange={setUnits} options={[{ id: "mi", label: "Miles, feet" }, { id: "km", label: "Kilometers, meters" }]} value={u} />
      <p className="mt-2 text-[14.5px] text-muted-ink">Kept in this browser.</p>
    </div>
  );
}

export function Download() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button
        busy={busy}
        className="mt-4"
        look="plain"
        onClick={async () => {
          setBusy(true);
          const got = await askFor("my_club_data", {});
          setBusy(false);
          setError(got.ok ? null : got.message);
          if (!got.ok) return;
          const url = URL.createObjectURL(new Blob([JSON.stringify(got.data, null, 2)], { type: "application/json" }));
          const a = Object.assign(document.createElement("a"), { href: url, download: "apex-clubs.json" });
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 10_000);
        }}
      >
        Download it
      </Button>
      {error && <p className="mt-3 text-[15px] text-d5">{error}</p>}
    </>
  );
}

/** Goes to a fresh page, so nothing of this person's is left in the browser's memory. */
const leave = () => {
  try {
    sessionStorage.clear();
  } catch {
    // Storage is off: there was nothing in it.
  }
  window.location.replace("/clubs");
};

export function Out() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const go = async (everywhere: boolean) => {
    setBusy(everywhere ? "all" : "here");
    try {
      leaving.start();
      const done = await signOut(everywhere);
      if (done.ok) return leave();
      leaving.stop();
      setError(done.message);
    } catch (e) {
      leaving.stop();
      setError(plain(e));
    }
    setBusy(null);
  };
  return (
    <>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button busy={busy === "here"} disabled={!!busy} onClick={() => void go(false)}>
          Sign out
        </Button>
        <Confirm ask="You’ll be signed out on every computer and phone, and in the Apex app. Another device can take up to an hour to notice." onYes={() => go(true)} yes="Sign out everywhere">
          Sign out everywhere
        </Confirm>
      </div>
      {error && <p className="mt-3 text-[15px] text-d5">{error}</p>}
    </>
  );
}

export function DeleteAccount() {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-2">
      <p className="mb-4 max-w-[58ch] text-[16px] text-muted-ink leading-relaxed">It’s the same account as the app. Your hikes, photos, rankings, imports and club answers are deleted for good. Any club you own closes, so hand it on first.</p>
      <Confirm
        ask="This deletes your whole Apex account, in the app too. It can’t be undone."
        look="danger"
        onYes={async () => {
          try {
            leaving.start();
            const done = await deleteAccount();
            if (done.ok) return leave();
            leaving.stop();
            setError(done.message);
          } catch (e) {
            leaving.stop();
            setError(plain(e));
          }
        }}
        yes="Delete my account"
      >
        Delete my account
      </Confirm>
      {error && (
        <div className="mt-4">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}
    </div>
  );
}
