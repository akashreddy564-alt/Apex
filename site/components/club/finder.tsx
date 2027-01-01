"use client";

import { Bookmark, MapPin, Search as Glass, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Button, Chip, Confirm, Field, inputClass, Notice } from "@/components/account/ui";
import { CARD, buttonClass } from "@/lib/look";
import type { ClubRef, Found, Search, Wants } from "@/lib/club";
import { address, MODES, same, type Mode } from "@/lib/finder";
import { plural, useUnits } from "@/lib/units";
import { askFor, useDo } from "@/lib/useDo";
import { cn } from "@/lib/utils";
import { missingWords, tellAgain, wantsLine, whyWords } from "@/lib/words";

import { Led, Numbers } from "./facts";
import { WantsForm } from "./wants-form";

export interface Results {
  routes: Found[];
  total: number;
  unsure: Found[];
  unsure_total: number;
}
interface Near {
  lon: number;
  lat: number;
  km: number;
  name: string;
}
const MOST = 3;

export function Finder({ club, leads, drafts, searches, usual, first, ...start }: { club: ClubRef; leads: boolean; drafts: number; searches: { club: Search[]; mine: Search[] }; usual: Wants; first: Results; wants: Wants; mode: Mode; text: string }) {
  const u = useUnits();
  const [wants, setWants] = useState(start.wants);
  const [mode, setMode] = useState(start.mode);
  const [text, setText] = useState(start.text);
  // Kept on this page only: never saved, and never put in the address.
  const [near, setNear] = useState<Near | null>(null);
  const [open, setOpen] = useState(false);
  const [got, setGot] = useState(first);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ id: string; name: string }[]>([]);
  const turn = useRef(0);
  const started = useRef(false);

  const asked = JSON.stringify([wants, mode, text.trim(), near && [near.lon, near.lat, near.km]]);
  async function look(offset: number, me: number) {
    setBusy(true);
    const answer = await askFor<Results>("find_club_routes", { p_club: club.id, p_wants: near ? { ...wants, near: { lon: near.lon, lat: near.lat, km: near.km } } : wants, p_mode: mode, p_text: text.trim(), p_offset: offset });
    if (me !== turn.current) return;
    setBusy(false);
    if (!answer.ok) return setError(answer.message);
    setError(null);
    setGot((was) => (offset ? { ...answer.data, routes: [...was.routes, ...answer.data.routes] } : answer.data));
  }
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      return;
    }
    const me = ++turn.current;
    const q = address(wants, mode, text);
    window.history.replaceState(null, "", q ? `?${q}` : window.location.pathname);
    const wait = setTimeout(() => void look(0, me), 280);
    return () => clearTimeout(wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `asked` is all of it, compared by value
  }, [asked]);

  const clear = () => {
    setWants({});
    setNear(null);
    setText("");
  };
  const presets = [...searches.club, ...searches.mine];
  const narrowed = Object.keys(wants).length > 0 || !!near;
  const none = got.routes.length === 0;
  const pick = (r: Found) => setPicked((was) => (was.some((p) => p.id === r.id) ? was.filter((p) => p.id !== r.id) : was.length < MOST ? [...was, { id: r.id, name: r.name }] : was));

  return (
    <div className={picked.length ? "pb-24" : ""}>
      {(presets.length > 0 || Object.keys(usual).length > 0) && (
        <div aria-label="Saved searches" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&>*]:shrink-0" role="group">
          {Object.keys(usual).length > 0 && (
            <Chip on={!near && same(wants, usual)} onClick={() => setWants(usual)}>
              My usual
            </Chip>
          )}
          {presets.map((s) => (
            <Chip key={s.id} on={!near && same(wants, s.wants)} onClick={() => setWants(s.wants)}>
              {s.name}
            </Chip>
          ))}
        </div>
      )}

      <div className={`${CARD} p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-0 flex-1 basis-60">
            <Glass aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-ink" />
            <input aria-label="Route or place name" className={cn(inputClass, "pl-10")} maxLength={60} onChange={(e) => setText(e.target.value)} placeholder="Route or place" type="search" value={text} />
          </div>
          <Button aria-controls="filters" aria-expanded={open} look="plain" onClick={() => setOpen(!open)}>
            <SlidersHorizontal aria-hidden className="size-4" /> {open ? "Done" : narrowed ? "Change" : "Narrow it down"}
          </Button>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-3 text-[15px]">
          <span className="min-w-0 break-words">{wantsLine(wants, u, near)}</span>
          {(narrowed || text) && (
            <button className="min-h-11 text-muted-ink underline underline-offset-4" onClick={clear} type="button">
              Clear
            </button>
          )}
        </p>
        <div hidden={!open} id="filters">
          <div className="mt-3 border-line border-t pt-5">
            <WantsForm name="find" onChange={setWants} value={wants} />
            <NearPlace near={near} onChange={setNear} />
            <SaveSearch club={club} leads={leads} presets={searches} wants={wants} />
          </div>
        </div>
      </div>

      <div aria-label="Order" className="-mx-5 mt-6 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&>*]:shrink-0" role="group">
        {(Object.keys(MODES) as Mode[]).map((m) => (
          <Chip key={m} on={mode === m} onClick={() => setMode(m)}>
            {MODES[m]}
          </Chip>
        ))}
      </div>
      {mode === "new" && <p className="mt-3 text-[14.5px] text-muted-ink">Routes that aren’t in your Apex log or imports. You may have walked them before you kept one.</p>}
      {mode === "again" && <p className="mt-3 text-[14.5px] text-muted-ink">Routes most members would do again, where at least five have answered, and ones you said yes to.</p>}

      <p aria-live="polite" className="mt-6 font-semibold text-[16px]" role="status">
        {busy ? "Looking…" : `${plural(got.total, "route")}${got.unsure_total ? `, and ${got.unsure_total} that need${got.unsure_total === 1 ? "s" : ""} confirming` : ""}`}
      </p>
      {error && (
        <div className="mt-4">
          <Notice action={<Button look="plain" onClick={() => void look(0, ++turn.current)}>Try again</Button>} tone="bad">
            {error}
          </Notice>
        </div>
      )}

      <ul className={cn("mt-3 grid gap-3 transition-opacity lg:grid-cols-2", (busy || error) && "opacity-55")}>
        {got.routes.map((r) => (
          <Card full={picked.length >= MOST} key={r.id} onPick={() => pick(r)} picked={picked.some((p) => p.id === r.id)} r={r} slug={club.slug} wants={wants} />
        ))}
      </ul>
      {!busy && none && (
        <div className="mt-2 max-w-[58ch] text-[16px] leading-relaxed">
          <p>{mode === "again" ? "No route here has enough answers yet." : mode === "new" ? "You’ve done everything that fits." : narrowed || text ? "Nothing fits all of that." : "The club hasn’t shared any routes yet."}</p>
          {(narrowed || text || mode !== "best") && (
            <Button
              className="mt-4"
              look="plain"
              onClick={() => {
                clear();
                setMode("best");
              }}
            >
              See every route
            </Button>
          )}
        </div>
      )}
      {got.routes.length < got.total && (
        <Button busy={busy} className="mt-5" look="plain" onClick={() => void look(got.routes.length, ++turn.current)}>
          Show more
        </Button>
      )}

      {got.unsure.length > 0 && (
        <section aria-labelledby="unsure" className="mt-12">
          <h2 className="font-display font-bold text-[1.5rem] tracking-[-0.025em]" id="unsure">
            Needs confirmation
          </h2>
          <p className="mt-1.5 max-w-[60ch] text-[15.5px] text-muted-ink leading-relaxed">These fit everything we know, but something you asked about is missing. Check with a leader.</p>
          <ul className="mt-4 grid gap-3 lg:grid-cols-2">
            {got.unsure.map((r) => (
              <Card full={picked.length >= MOST} key={r.id} onPick={() => pick(r)} picked={picked.some((p) => p.id === r.id)} r={r} slug={club.slug} wants={wants} />
            ))}
          </ul>
        </section>
      )}
      {leads && drafts > 0 && <Drafts club={club} />}

      {picked.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-line border-t bg-paper/95 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 sm:px-3">
            <p className="min-w-0 truncate text-[15px]" role="status">
              {picked.length === 1 ? `${picked[0]!.name}. Pick one or two more.` : picked.map((p) => p.name).join(", ")}
            </p>
            <div className="flex shrink-0 gap-2">
              <button aria-label="Clear what’s picked" className="press flex size-11 items-center justify-center rounded-full hover:bg-raised" onClick={() => setPicked([])} type="button">
                <X aria-hidden className="size-5" />
              </button>
              {picked.length > 1 && (
                <Link className={buttonClass()} href={`/clubs/${club.slug}/compare?routes=${picked.map((p) => p.id).join(",")}`}>
                  Compare {picked.length}
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Card({ r, slug, wants, picked, full, onPick }: { r: Found; slug: string; wants: Wants; picked: boolean; full: boolean; onPick: () => void }) {
  const u = useUnits();
  const why = whyWords(r, wants, u);
  const again = tellAgain(r.again);
  return (
    <li className={cn(CARD, "flex flex-col p-4 sm:p-5", picked && "ring-2 ring-forest")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words font-semibold text-[17px] leading-snug">
            <Link className="underline-offset-4 hover:underline" href={`/clubs/${slug}/routes/${r.id}`}>
              {r.name}
            </Link>
          </h3>
          {r.area && <p className="text-[15px] text-muted-ink">{r.area}</p>}
        </div>
        {r.saved && <Bookmark aria-label="Saved" className="mt-1 size-[18px] shrink-0 fill-climb text-climb" role="img" />}
      </div>
      <Numbers className="mt-2.5" of={r} />
      {r.missing.length > 0 && <p className="mt-2.5 font-medium text-[14.5px] text-climb">{missingWords(r.missing)}.</p>}
      {r.warnings && <p className="mt-2.5 text-[14.5px]">Warning: {r.warnings}</p>}
      {why.length > 0 && <p className="mt-2.5 text-[14.5px] text-muted-ink leading-relaxed">{why.join(". ")}.</p>}
      {again && !r.why.includes("again") && <p className="mt-1 text-[14.5px] text-muted-ink">{again}.</p>}
      <div className="mt-auto flex items-center justify-between gap-x-3 pt-2">
        <p className="min-w-0 text-[14px] text-muted-ink">
          <Led last={r.last_led} led={r.led} />
        </p>
        <label className={cn("-mr-3 flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full px-3 font-medium text-[14.5px] hover:bg-raised/60", full && !picked && "cursor-not-allowed opacity-50")}>
          <input aria-label={`Compare ${r.name}`} checked={picked} className="size-[18px] accent-forest" disabled={full && !picked} onChange={onPick} type="checkbox" />
          Compare
        </label>
      </div>
    </li>
  );
}

function Drafts({ club }: { club: ClubRef }) {
  return (
    <p className="mt-10 border-line border-t pt-5 text-[15.5px]">
      <Link className="underline underline-offset-4" href={`/clubs/${club.slug}/routes`}>
        Draft and retired routes
      </Link>
      , which only leaders see.
    </p>
  );
}

const KM = [10, 25, 50, 100];
function NearPlace({ near, onChange }: { near: Near | null; onChange: (n: Near | null) => void }) {
  const u = useUnits();
  const [q, setQ] = useState("");
  const [places, setPlaces] = useState<{ id: string; name: string; state: string | null; lon: number; lat: number }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function look() {
    if (q.trim().length < 2) return;
    setBusy(true);
    const got = await askFor<{ id: string; name: string; state: string | null; lon: number; lat: number }[]>("find_places", { q: q.trim().slice(0, 60), lim: 5 });
    setBusy(false);
    setError(got.ok ? null : got.message);
    if (got.ok) setPlaces(got.data);
  }
  return (
    <div className="mt-7 max-w-xl">
      <Field hint="Measured in a straight line to where the trail starts, not along roads. Only for this search: it isn’t saved." id="near" label="Near a town or park">
        <div className="flex gap-2">
          <input
            aria-describedby="near-hint"
            className={inputClass}
            id="near"
            maxLength={60}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              void look();
            }}
            value={q}
          />
          <Button busy={busy} className="shrink-0" look="plain" onClick={() => void look()}>
            Look up
          </Button>
        </div>
      </Field>
      {error && <p className="mt-2 text-[14.5px] text-d5">{error}</p>}
      {places && !near && (
        <div className="mt-3 flex flex-wrap gap-2" role="status">
          {places.length === 0 && <p className="text-[15px] text-muted-ink">No place by that name.</p>}
          {places.map((p) => (
            <Chip
              key={p.id}
              on={false}
              onClick={() => {
                onChange({ lon: p.lon, lat: p.lat, km: u === "mi" ? 40.23 : 50, name: p.name });
                setPlaces(null);
              }}
            >
              {p.name}
              {p.state && `, ${p.state}`}
            </Chip>
          ))}
        </div>
      )}
      {near && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-[15px]">
            <MapPin aria-hidden className="size-4 text-climb" /> {near.name}, within
          </span>
          {KM.map((n) => {
            const km = u === "mi" ? Math.round(n * 160.9344) / 100 : n;
            return (
              <Chip key={n} on={Math.abs(near.km - km) < 0.1} onClick={() => onChange({ ...near, km })}>
                {n} {u}
              </Chip>
            );
          })}
          <button className="min-h-11 px-2 text-[15px] text-muted-ink underline underline-offset-4" onClick={() => onChange(null)} type="button">
            Anywhere
          </button>
        </div>
      )}
    </div>
  );
}

function SaveSearch({ club, leads, wants, presets }: { club: ClubRef; leads: boolean; wants: Wants; presets: { club: Search[]; mine: Search[] } }) {
  const { run, busy, error } = useDo();
  const [name, setName] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  if (!Object.keys(wants).length) return null;
  const save = async (forClub: boolean) => {
    const is = (forClub ? presets.club : presets.mine).find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
    if ((await run("save_hike_search", { p_name: name, p_wants: wants, p_club: forClub ? club.id : null, p_search: is?.id ?? null }, forClub ? "club" : "me")).ok) {
      setSaid(`${is ? "Changed" : "Saved"}: ${name.trim()}.`);
      setName("");
    }
  };
  const was = [...(leads ? presets.club : []), ...presets.mine].find((s) => same(s.wants, wants));
  return (
    <div className="mt-7 border-line border-t pt-5">
      <div className="max-w-xl">
        <Field hint={leads ? "“Wednesday social”, say. Use the same name again to change it." : "Use the same name again to change it."} id="search-name" label="Save this search" maxLength={40} onChange={(e) => setName(e.target.value)} value={name} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2.5">
        <Button busy={busy === "me"} disabled={name.trim().length < 2 || !!busy} look={leads ? "plain" : "main"} onClick={() => void save(false)}>
          Save for me
        </Button>
        {leads && (
          <Button busy={busy === "club"} disabled={name.trim().length < 2 || !!busy} onClick={() => void save(true)}>
            Save for the club
          </Button>
        )}
        <Button busy={busy === "usual"} disabled={!!busy} look="plain" onClick={async () => (await run("save_hike_preferences", { p_wants: wants }, "usual")).ok && setSaid("Saved as your usual.")}>
          Use as my usual
        </Button>
        {was && (
          <Confirm ask={`Delete the search “${was.name}”${presets.club.includes(was) ? " for everyone in the club" : ""}?`} onYes={async () => void (await run("delete_hike_search", { p_search: was.id }))} yes="Delete it">
            Delete “{was.name}”
          </Confirm>
        )}
      </div>
      <p className="mt-3 text-[14.5px]" role="status">
        {error ? <span className="text-d5">{error}</span> : said}
      </p>
    </div>
  );
}
