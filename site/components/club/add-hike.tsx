"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { Bones, Button, buttonClass, Check, Choice, Field, inputClass, Notice } from "@/components/account/ui";
import { clubPage, type ClubFacts } from "@/lib/clubs";
import { amount } from "@/lib/outings";
import { useAccount } from "@/lib/session";
import { plain, rpc } from "@/lib/supabase";
import { climb, climbUnit, distance, distanceValue, shortDate, useUnits } from "@/lib/units";
import { useLoad } from "@/lib/useLoad";

import { InviteLink } from "./invite";

interface Mine {
  log_id: string;
  name: string;
  region: string;
  hiked_at: string | null;
  km: number;
  gain_m: number | null;
  source: string;
}
interface Trail {
  id: string;
  name: string;
  region: string;
  distance_km: number;
  elevation_gain_m: number | null;
}

export function AddHike({ slug }: { slug: string }) {
  const page = useLoad(slug, () => clubPage(slug, "month"));
  const mine = useLoad("mine", () => rpc<Mine[]>("my_hikes", { p_limit: 200 }));
  if (page.loading || mine.loading) return <Bones />;
  if (!page.data && page.error)
    return (
      <Notice action={<Button look="plain" onClick={page.reload}>Try again</Button>} tone="bad">
        {page.error}
      </Notice>
    );
  const role = page.data?.role;
  if (!page.data || (role !== "owner" && role !== "admin"))
    return <Notice action={<Link className={buttonClass("plain")} href={`/clubs/${slug}`}>Go to the club</Link>}>Only the club’s owner and admins can add its hikes.</Notice>;
  // If their own hikes don't load, typing it in still works.
  return <Form club={page.data.club} hikes={(mine.data ?? []).filter((h) => (h.source === "recorded" || h.source === "import") && h.hiked_at)} />;
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function Form({ club, hikes }: { club: ClubFacts; hikes: Mine[] }) {
  const units = useUnits();
  const { profile } = useAccount();
  const [from, setFrom] = useState<"mine" | "typed">(hikes.length ? "mine" : "typed");
  const [log, setLog] = useState("");
  const [title, setTitle] = useState("");
  const [trail, setTrail] = useState<Trail | null>(null);
  const [day, setDay] = useState("");
  const [far, setFar] = useState("");
  const [up, setUp] = useState("");
  const [went, setWent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ code: string; title: string } | null>(null);

  function pickHike(id: string) {
    setLog(id);
    const h = hikes.find((x) => x.log_id === id);
    // A name with no place is a private one: the leader decides what to call it.
    if (h?.region && !title) setTitle(h.name);
  }
  function pickTrail(t: Trail | null) {
    setTrail(t);
    if (!t) return;
    if (!title) setTitle(t.name);
    setFar(distanceValue(t.distance_km, units));
    setUp(t.elevation_gain_m ? String(Math.round(units === "mi" ? t.elevation_gain_m * 3.28084 : t.elevation_gain_m)) : "");
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 2) return setError("Give the hike a name.");
    let p: Record<string, unknown> = { title: title.trim(), log_id: log };
    if (from === "mine") {
      if (!log) return setError("Pick which of your hikes it was.");
    } else {
      const d = amount(far);
      const g = amount(up);
      if (!day) return setError("Pick the day of the hike.");
      if (Number.isNaN(d) || d === 0) return setError("Check the distance.");
      if (Number.isNaN(g)) return setError("Check the climb.");
      p = {
        title: title.trim(),
        hiked_on: day,
        trail_id: trail?.id ?? null,
        km: d === null ? null : units === "mi" ? d / 0.621371 : d,
        gain_m: g === null ? null : units === "mi" ? g / 3.28084 : g,
        went,
      };
    }
    setBusy(true);
    try {
      setMade({ code: await rpc<string>("create_club_outing", { p_club: club.id, p }), title: title.trim() });
      window.scrollTo(0, 0);
    } catch (err) {
      setError(plain(err));
    }
    setBusy(false);
  }

  if (made)
    return (
      <div>
        <h2 className="break-words font-display font-bold text-[1.6rem] leading-tight tracking-[-0.025em]">{made.title} is in. Now send the link.</h2>
        <p className="mt-2 mb-6 max-w-[56ch] text-muted-ink leading-relaxed">
          Everyone who came opens it on any phone and taps “I was there”. People who aren’t in {club.name} yet can join from it too, so keep it to your group. It works for 30 days.
        </p>
        <InviteLink club={made.title} code={made.code} kind="outing" />
        <Link className={buttonClass("plain", "mt-8")} href={`/clubs/${club.slug}`}>
          Go to the club
        </Link>
      </div>
    );

  return (
    <form className="space-y-7" noValidate onSubmit={save}>
      {hikes.length > 0 && (
        <fieldset>
          <legend className="font-semibold text-[17px]">Where the details come from</legend>
          <div className="mt-2 border-line border-y">
            <Choice checked={from === "mine"} name="from" onChange={() => setFrom("mine")} title="One of my hikes" value="mine">
              The club gets its day, distance, climb and trail name, if the trail is on Apex. Never your route.
            </Choice>
            <Choice checked={from === "typed"} name="from" onChange={() => setFrom("typed")} title="I’ll type it in" value="typed" />
          </div>
        </fieldset>
      )}
      {from === "mine" ? (
        <Field id="which" label="Which hike">
          <select className={inputClass} id="which" onChange={(e) => pickHike(e.target.value)} value={log}>
            <option value="">Pick one</option>
            {hikes.map((h) => (
              <option key={h.log_id} value={h.log_id}>
                {shortDate(h.hiked_at!)}, {h.name}, {distance(h.km, units)}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <TrailPicker onPick={pickTrail} trail={trail} />
      )}
      <Field autoComplete="off" hint="Members and anyone with the link see this." id="hike-name" label="Name" maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Saturday on the ridge" value={title} />
      {from === "typed" && (
        <>
          <Field hint="For an overnight trip, the day it ended." id="day" label="Day" max={today()} onChange={(e) => setDay(e.target.value)} type="date" value={day} />
          <div className="grid grid-cols-2 gap-4">
            <Field autoComplete="off" id="far" inputMode="decimal" label={`Distance (${units})`} onChange={(e) => setFar(e.target.value)} value={far} />
            <Field autoComplete="off" id="up" inputMode="decimal" label={`Climb (${climbUnit(units)})`} onChange={(e) => setUp(e.target.value)} value={up} />
          </div>
          <Check checked={went} onChange={setWent}>
            I was there too{profile ? `, count me (${profile.display_name})` : ""}
          </Check>
        </>
      )}
      <p className="max-w-[58ch] text-[15px] text-muted-ink leading-relaxed">
        The distance is the hike’s own. People who confirm count as one hike each, and nobody is given miles they didn’t measure.
      </p>
      {error && <Notice tone="bad">{error}</Notice>}
      <Button busy={busy} className="min-h-12" type="submit">
        {busy ? "Adding it…" : "Add it and get the link"}
      </Button>
    </form>
  );
}

function TrailPicker({ trail, onPick }: { trail: Trail | null; onPick: (t: Trail | null) => void }) {
  const units = useUnits();
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setAsked(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  const found = useLoad(asked.length >= 3 ? asked : null, () => rpc<Trail[]>("search_catalog", { q: asked, lim: 6 }));
  if (trail)
    return (
      <div>
        <p className="font-semibold text-[15px]">Trail</p>
        <div className="mt-2 flex items-center justify-between gap-4 rounded-lg bg-white px-3.5 py-3">
          <p className="min-w-0">
            <span className="block break-words font-semibold">{trail.name}</span>
            <span className="block text-[14px] text-muted-ink">{trail.region}</span>
          </p>
          <Button look="plain" onClick={() => onPick(null)}>
            Change
          </Button>
        </div>
      </div>
    );
  const list = asked.length >= 3 && text.trim().length >= 3 ? found.data : undefined;
  return (
    <div>
      <Field autoComplete="off" enterKeyHint="search" hint="Skip this if it isn’t on Apex." id="trail" label="Trail (optional)" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} placeholder="Search by name" type="search" value={text} />
      <div aria-live="polite">
        {found.error && asked.length >= 3 && <p className="mt-2 text-[15px] text-d5">{found.error}</p>}
        {list?.length === 0 && !found.stale && <p className="mt-2 text-[15px] text-muted-ink">No trail by that name. You can still add the hike without one.</p>}
        {!!list?.length && (
          <ul className="mt-2 border-line border-t">
            {list.map((t) => (
              <li className="border-line border-b" key={t.id}>
                <button className="block min-h-11 w-full px-1 py-2.5 text-left hover:bg-white" onClick={() => onPick(t)} type="button">
                  <span className="block font-semibold">{t.name}</span>
                  <span className="block text-[14px] text-muted-ink">
                    {[t.region, distance(t.distance_km, units), t.elevation_gain_m && `${climb(t.elevation_gain_m, units)} up`].filter(Boolean).join(", ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
