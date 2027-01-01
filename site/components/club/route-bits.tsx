"use client";

import { Bookmark } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Area, Button, Confirm, Field, Notice } from "@/components/account/ui";
import type { ClubRef, Route } from "@/lib/club";
import { useDo } from "@/lib/useDo";

export function SaveRoute({ id, saved }: { id: string; saved: boolean }) {
  const { run, busy, error } = useDo();
  return (
    <>
      <Button aria-pressed={saved} busy={!!busy} look="plain" onClick={() => void run("save_route_for_me", { p_route: id, p_on: !saved })}>
        <Bookmark aria-hidden className={saved ? "size-4 fill-climb text-climb" : "size-4"} /> {saved ? "Saved for you" : "Save for me"}
      </Button>
      {error && (
        <p className="basis-full text-[15px] text-d5" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

export function AddNote({ route, today }: { route: string; today: string }) {
  const { run, busy, error } = useDo();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [on, setOn] = useState(today);
  if (!open)
    return (
      <Button className="mt-3" look="plain" onClick={() => setOpen(true)}>
        Add what you saw
      </Button>
    );
  return (
    <form
      className="mt-4 space-y-4"
      onSubmit={async (e: FormEvent) => {
        e.preventDefault();
        if (!(await run("add_route_note", { p_route: route, p_body: body, p_seen_on: on })).ok) return;
        setBody("");
        setOpen(false);
      }}
    >
      <Area hint="Trees down, creek height, a closed lot. Members see it with the day, not your name." id="note" label="What you saw" maxLength={400} onChange={(e) => setBody(e.target.value)} value={body} />
      <div className="max-w-52">
        <Field id="seen" label="Day you saw it" max={today} onChange={(e) => setOn(e.target.value)} type="date" value={on} />
      </div>
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="flex gap-3">
        <Button busy={!!busy} disabled={body.trim().length < 2} type="submit">
          Add it
        </Button>
        <Button look="plain" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function DeleteNote({ id }: { id: string }) {
  const { run, busy } = useDo();
  return (
    <button className="min-h-11 shrink-0 px-1 text-[14.5px] text-muted-ink underline underline-offset-4 disabled:opacity-50" disabled={!!busy} onClick={() => void run("delete_route_note", { p_note: id })} type="button">
      Remove<span className="sr-only"> this note</span>
    </button>
  );
}

/** Retiring and bringing back. A route is never deleted: outings point at it. */
export function PutBack({ club, route: r }: { club: ClubRef; route: Route }) {
  const { run, busy, error } = useDo();
  const put = (status: Route["status"]) =>
    run("save_club_route", { p_club: club.id, p_route: r.id, p_revision: r.revision, p: { name: r.name, area: r.area, shape: r.shape, distance_m: r.distance_m, gain_m: r.gain_m, pace: r.pace, terrain: r.terrain, warnings: r.warnings, trail_id: r.trail?.id ?? null, status } });
  return (
    <div className="border-line border-t pt-6">
      {error && (
        <div className="mb-4">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}
      {r.status === "shared" ? (
        <Confirm ask="It leaves the library, so nobody finds it or plans with it. Past outings keep it, and you can bring it back." onYes={async () => void (await put("retired"))} yes="Retire it">
          Retire this route
        </Confirm>
      ) : (
        <Button busy={!!busy} look={r.status === "draft" ? "main" : "plain"} onClick={() => void put("shared")}>
          {r.status === "draft" ? "Share with the club" : "Bring it back"}
        </Button>
      )}
    </div>
  );
}
