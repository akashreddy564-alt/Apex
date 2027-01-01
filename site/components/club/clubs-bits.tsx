"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { Button, Field, Notice } from "@/components/account/ui";
import type { MyClubs } from "@/lib/club";
import { shortDate } from "@/lib/units";
import { useDo } from "@/lib/useDo";

import { Zone } from "./people-bits";

const SAYS = { pending: "Waiting for a yes", rejected: "The club said no this time", removed: "You’re no longer in this club" } as const;

export function RequestRow({ r }: { r: MyClubs["requests"][number] }) {
  const { run, busy, error } = useDo();
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-2 py-4">
      <span className="rounded-lg bg-white px-3 py-1.5 font-display font-bold text-[1.1rem] tracking-[0.06em] ring-1 ring-line">
        <span className="sr-only">Your code: </span>
        {r.ref}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-[16px]">{SAYS[r.state]}</p>
        <p className="text-[14.5px] text-muted-ink" suppressHydrationWarning>
          Asked {shortDate(r.asked_at)}
        </p>
        {error && <p className="text-[14.5px] text-d5">{error}</p>}
      </div>
      {r.state === "pending" && (
        <Button busy={!!busy} look="plain" onClick={() => void run("withdraw_club_request", { p_ref: r.ref })}>
          Take it back
        </Button>
      )}
    </li>
  );
}

export function OpenClubAgain({ c }: { c: MyClubs["closed"][number] }) {
  const { run, busy, error } = useDo();
  return (
    <li className="flex flex-wrap items-center justify-between gap-4 py-4">
      <div className="min-w-0">
        <p className="break-words font-semibold text-[16px]">{c.name}</p>
        <p className="text-[14.5px] text-muted-ink" suppressHydrationWarning>
          Closed {shortDate(c.archived_at)}
        </p>
        {error && <p className="text-[14.5px] text-d5">{error}</p>}
      </div>
      <Button busy={!!busy} look="plain" onClick={() => void run("restore_club", { p_club: c.id })}>
        Open it again
      </Button>
    </li>
  );
}

export function NewClub() {
  const { run, busy, error } = useDo();
  const router = useRouter();
  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [zone, setZone] = useState("America/New_York");
  const [wrong, setWrong] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows its own time zone
  useEffect(() => setZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);
  return (
    <form
      className="max-w-lg space-y-6"
      noValidate
      onSubmit={async (e: FormEvent) => {
        e.preventDefault();
        setWrong(name.trim().length < 2);
        if (name.trim().length < 2) return;
        const got = await run<string>("create_club", { p_name: name, p_region: region, p_time_zone: zone });
        if (got.ok) router.push(`/clubs/${got.data}`);
      }}
    >
      <Field error={wrong ? "Give the club a name." : null} id="new-name" label="Club name" maxLength={80} onChange={(e) => setName(e.target.value)} value={name} />
      <Field hint="A town or region is enough." id="new-region" label="Where you hike (optional)" maxLength={80} onChange={(e) => setRegion(e.target.value)} value={region} />
      <Zone id="new-zone" onChange={setZone} value={zone} />
      {error && <Notice tone="bad">{error}</Notice>}
      <Button busy={!!busy} className="min-h-12 px-7" type="submit">
        {busy ? "Starting…" : "Start the club"}
      </Button>
      <p className="text-[15px] text-muted-ink leading-relaxed">Nobody can find it or get in without your yes. You’ll add a first route next.</p>
    </form>
  );
}
