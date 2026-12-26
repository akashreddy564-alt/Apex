"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";

import { Bones, Button, buttonClass, Face, Notice, Tabs } from "@/components/account/ui";
import { clubBoard, clubPage, fromShare, type BoardRow, type ClubPage, type Metric, type Period } from "@/lib/clubs";
import { countReturn, countStep } from "@/lib/count";
import { useAccount } from "@/lib/session";
import { pictureUrl, supabase } from "@/lib/supabase";
import { climb, climbUnit, count, distance, plural, shortDate, useUnits, type Units } from "@/lib/units";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/utils";

import { Join } from "./join";
import { Outings } from "./outings";
import { Ascent } from "./parts/ascent";
import { CARD, Faces, HEAD, Roll } from "./parts/bits";
import { Podium } from "./parts/podium";
import { Pines, Poster } from "./parts/poster";
import { Signs } from "./parts/signs";
import { TrailCard, type TrailShape } from "./parts/trail-card";
import { Ridge } from "./ridge";

const PERIODS: { id: Period; label: string; ago: string }[] = [
  { id: "week", label: "This week", ago: "this far into last week" },
  { id: "month", label: "This month", ago: "this far into last month" },
  { id: "year", label: "This year", ago: "this far into last year" },
  { id: "all", label: "All time", ago: "" },
];
const METRICS: { id: Metric; label: string }[] = [
  { id: "gain_m", label: "Climb" },
  { id: "km", label: "Distance" },
  { id: "hikes", label: "Hikes" },
  { id: "trails", label: "Trails" },
];

export function ClubView({ slug }: { slug: string }) {
  const { state, session } = useAccount();
  const who = state === "loading" ? null : (session?.user.id ?? "visitor");
  // A new person starts from nothing: what the last one saw goes at once.
  return <ClubFor key={who} slug={slug} who={who} />;
}

function ClubFor({ slug, who }: { slug: string; who: string | null }) {
  const [period, setPeriod] = useState<Period>("month");
  const page = useLoad(who && `${who}:${slug}:${period}`, () => clubPage(slug, period));

  if (page.loading || who === null)
    return (
      <div className="mx-auto max-w-6xl px-5 pt-14 sm:px-8">
        <Bones rows={5} />
      </div>
    );
  if (page.data === undefined)
    return (
      <div className="mx-auto max-w-2xl px-5 pt-14 sm:px-8">
        <Notice action={<Button look="plain" onClick={page.reload}>Try again</Button>} tone="bad">
          {page.error}
        </Notice>
      </div>
    );
  if (page.data === null)
    return (
      <div className="mx-auto max-w-2xl px-5 pt-14 sm:px-8">
        <h1 className="font-display font-extrabold text-[2.4rem] leading-none tracking-[-0.03em]">No club here</h1>
        <p className="mt-4 text-muted-ink leading-relaxed">The address may be mistyped, or the club was deleted.</p>
        <Link className={buttonClass("main", "mt-6")} href="/clubs">
          Go to clubs
        </Link>
      </div>
    );
  return <Loaded error={page.error} page={page.data} period={period} reload={page.reload} setPeriod={setPeriod} stale={page.stale} />;
}

function Loaded({ page, period, setPeriod, stale, error, reload }: { page: ClubPage; period: Period; setPeriod: (p: Period) => void; stale: boolean; error?: string; reload: () => void }) {
  const { club, role, asked } = page;
  const leads = role === "owner" || role === "admin";
  const cover = pictureUrl("club-images", club.cover_path);
  const weeks = page.weeks ?? [];
  const fresh = role !== null && page.started === false;
  // The server can't name a private club in the title; its members can see it.
  useEffect(() => {
    if (role) document.title = `${club.name} on Apex`;
  }, [role, club.name]);
  useEffect(() => {
    if (role) countReturn();
    else countStep("opened");
  }, [role]);
  const ridge = weeks.length > 1 && weeks.every((w) => w.gain_m !== null) && weeks.some((w) => (w.gain_m ?? 0) > 0);

  // Members only: faces of people who share their name.
  const out = [...new Map((page.recent ?? []).map((r) => [r.username, { name: r.display_name, path: r.avatar_path }])).values()].slice(0, 5);
  const logo = pictureUrl("club-images", club.logo_path);

  return (
    <>
      <Poster
        cover={cover}
        front={
          <div className="relative">
            {ridge ? <Ridge className="-mb-px" weeks={weeks} /> : <div className="h-14 bg-forest [clip-path:polygon(0_60%,18%_20%,33%_52%,52%_6%,71%_46%,86%_18%,100%_55%,100%_100%,0_100%)]" />}
            <Pines className="pointer-events-none absolute -bottom-px left-0 h-16 text-[#12301f] sm:h-24" seed={club.slug} />
          </div>
        }
        seed={club.slug}
      >
        <div className={cn("mx-auto flex w-full max-w-6xl flex-col px-5 pt-10 sm:px-8 sm:pt-16", ridge ? "min-h-[400px] pb-24 sm:min-h-[430px]" : "min-h-[320px] pb-16")}>
          <motion.div animate={{ opacity: 1, y: 0 }} className={cover ? "text-white" : "text-ink"} initial={{ opacity: 0, y: 18 }} transition={{ duration: 0.7, ease: [0.23, 1, 0.32, 1] }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- small, resized before upload */}
            {logo && <img alt="" className="mb-5 size-16 rounded-2xl object-cover ring-4 ring-white/70 sm:size-20" src={logo} />}
            <h1 className={cn("break-words font-display font-extrabold tracking-[-0.045em]", club.name.length > 32 ? "max-w-[20ch] text-[clamp(2.1rem,5.4vw,4rem)] leading-[0.95]" : "max-w-[13ch] text-[clamp(2.7rem,8.4vw,6.2rem)] leading-[0.88]")}>{club.name}</h1>
            {(club.region || club.members !== undefined) && (
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
                {out.length > 1 && <Faces people={out} ring={cover ? "ring-white/80" : "ring-[#f3e6cc]"} />}
                <p className="font-medium text-[1.05rem]">
                  {club.region}
                  {club.region && club.members !== undefined && ", "}
                  {club.members !== undefined && plural(club.members, "member")}
                </p>
              </div>
            )}
            {role && (
              <div className="mt-6 flex flex-wrap gap-2.5">
                {leads && (
                  <Link className={buttonClass("main", cover ? "bg-paper text-ink hover:bg-white" : undefined)} href={`/clubs/${club.slug}/manage`}>
                    Invite and manage
                  </Link>
                )}
                <Link className={buttonClass("plain", cover ? "border-white/70 bg-black/25 text-white hover:bg-black/40" : "border-transparent bg-white/85 text-ink hover:bg-white")} href={`/settings#${club.slug}`}>
                  What I share
                </Link>
              </div>
            )}
            {!role && !asked && !page.locked && club.joining !== "invite" && (
              <a className={buttonClass("main", cn("mt-6", cover && "bg-paper text-ink hover:bg-white"))} href="#join">
                {club.joining === "approval" ? "Ask to join" : "Join the club"}
              </a>
            )}
          </motion.div>
        </div>
      </Poster>

      {!page.locked && !fresh && <Band page={page} period={period} setPeriod={setPeriod} stale={stale} />}

      <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        {error && (
          <div className="mt-8">
            <Notice action={<Button look="plain" onClick={reload}>Try again</Button>} tone="bad">
              {error}
            </Notice>
          </div>
        )}
        {role ? <Member leads={leads} page={page} period={period} /> : <Visitor asked={asked} page={page} reload={reload} />}
      </div>
    </>
  );
}

/** The skyline stands on this: the club's numbers for the time you pick. */
function Band({ page, period, setPeriod, stale }: { page: ClubPage; period: Period; setPeriod: (p: Period) => void; stale: boolean }) {
  const units = useUnits();
  const t = page.totals;
  const visitor = page.role === null;
  const km = t ? (units === "mi" ? t.km * 0.621371 : t.km) : 0;
  const facts = t
    ? [
        { label: "climbed", value: units === "mi" ? t.gain_m * 3.28084 : t.gain_m, unit: climbUnit(units), rough: true },
        { label: "hiked", value: km, unit: units, rough: true, digits: km >= 100 ? 0 : 1 },
        { label: t.hikes === 1 ? "hike" : "hikes", value: t.hikes },
        { label: t.people === 1 ? "person out" : "people out", value: t.people },
        { label: t.trails === 1 ? "trail" : "trails", value: t.trails },
      ]
    : [];
  return (
    <section aria-label="Club totals" className="relative -mt-px bg-forest text-paper">
      <div className="mx-auto max-w-6xl px-5 pt-7 pb-12 sm:px-8 sm:pb-16">
        <Tabs dark label="Time" onChange={setPeriod} options={PERIODS} value={period} />
        {t ? (
          <div className="mt-9 grid gap-x-16 gap-y-12 lg:grid-cols-[1fr_1.15fr] lg:items-end">
            <div>
              <dl aria-busy={stale} className={cn("grid grid-cols-2 gap-x-8 gap-y-7 transition-opacity", stale && "opacity-50")}>
                {facts.map((f, i) => (
                  <div className={cn("flex flex-col-reverse justify-end", i === 0 && "col-span-2")} key={i}>
                    <dt className="text-[15.5px] text-paper/80">{f.label}</dt>
                    <dd className={cn("whitespace-nowrap font-display font-extrabold leading-none tracking-[-0.04em] tabular-nums", i === 0 ? "text-[clamp(3.6rem,15vw,6rem)]" : "text-[clamp(2rem,8vw,2.9rem)]")}>
                      <Roll digits={f.digits} significant={visitor && f.rough ? 2 : undefined} value={f.value} />
                      {f.unit && <span className="ml-1.5 font-bold text-[0.4em] tracking-normal">{f.unit}</span>}
                    </dd>
                  </div>
                ))}
              </dl>
              <Compare pace={page.pace} period={period} total={t.gain_m} units={units} />
              {visitor && <p className="mt-6 text-[15px] text-paper/85">Rounded for visitors, and only people who share with their name.</p>}
              {!visitor && period === "week" && <p className="mt-4 text-[15px] text-paper/85">Weeks count people who share with their name.</p>}
            </div>
            <Ascent rough={visitor} total={t.gain_m} />
          </div>
        ) : (
          <p className="mt-6 max-w-[52ch] text-[1.05rem] text-paper/85 leading-relaxed">Totals show here once at least five people share hikes for this stretch of time, so no one person stands out.</p>
        )}
      </div>
    </section>
  );
}

function Compare({ pace, total, period, units }: { pace: ClubPage["pace"]; total: number; period: Period; units: Units }) {
  if (!pace || pace.before <= 0 || period === "all") return null;
  const gap = pace.now - pace.before;
  const ago = PERIODS.find((p) => p.id === period)!.ago;
  return (
    <p className="mt-6 text-[15px] text-paper/85">
      {gap === 0 ? "Exactly as much climbing as" : `${climb(Math.abs(gap), units)} ${gap > 0 ? "more" : "less"} climbing than`} {ago}{pace.now !== total && ", by people on the board"}.
    </p>
  );
}

function Section({ title, note, children, action, id }: { id?: string; title: string; note?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="mt-16 scroll-mt-8 sm:mt-24" id={id}>
      <div className="flex min-h-[52px] flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h2 className={HEAD}>{title}</h2>
          {note && <p className="mt-2.5 max-w-[58ch] text-[16px] text-muted-ink leading-relaxed">{note}</p>}
        </div>
        {action}
      </div>
      <div className="mt-7">{children}</div>
    </section>
  );
}

function Member({ page, period, leads }: { page: ClubPage; period: Period; leads: boolean }) {
  const units = useUnits();
  const share = fromShare(page.share);
  const fresh = page.started === false;
  return (
    <>
      {share.how === "off" ? !fresh && (
        <div className="mt-8">
          <Notice action={<Link className={buttonClass()} href={`/settings#${page.club.slug}`}>Choose what to share</Link>}>
            None of your hikes count here yet. You decide what this club sees.
          </Notice>
        </div>
      ) : (
        page.mine &&
        page.mine.waiting > 0 && (
          <div className="mt-8">
            <Notice>
              {plural(page.mine.waiting, "hike")} of yours will show up here soon. New hikes wait{" "}
              {share.delay % 24 === 0 ? plural(share.delay / 24, "day") : plural(share.delay, "hour")}, as you chose.
            </Notice>
          </div>
        )
      )}
      {fresh ? (
        <Start leads={leads} page={page} />
      ) : (
        <div className="grid gap-x-8 lg:grid-cols-[1.5fr_1fr]">
          <div className="min-w-0">
            <Board club={page.club.id} key={page.club.id} period={period} />
          </div>
          <div className="min-w-0">
            <Recent page={page} units={units} />
          </div>
        </div>
      )}
      <Outings club={page.club.id} leads={leads} period={fresh ? "all" : period} slug={page.club.slug} />
      <Trails page={page} />
      {!!page.favorites?.length && <Favorites list={page.favorites} />}
      <About page={page} />
    </>
  );
}

function Favorites({ list }: { list: NonNullable<ClubPage["favorites"]> }) {
  const signs = list.map((f) => ({ id: f.trail_id, place: f.place, name: f.trail_name, region: f.region, score: Number(f.avg_score).toFixed(1) }));
  return (
    <section className="mt-16 grid items-center gap-x-16 gap-y-10 sm:mt-24 lg:grid-cols-[1fr_1.25fr]">
      <div>
        <h2 className={HEAD}>The club’s favorites</h2>
        <p className="mt-3 max-w-[46ch] text-[16px] text-muted-ink leading-relaxed">Ranked by members who share their trails, out of 10. A trail needs three other people who ranked it, and nobody’s own ranking is shown.</p>
      </div>
      <Signs list={signs.slice(0, 5)} />
        {signs.length > 5 && (
          <ol className="lg:col-start-2">
            {signs.slice(5, 10).map((f) => (
              <li className="flex items-baseline gap-4 border-line border-b py-2.5" key={f.id}>
                <span className="w-6 shrink-0 font-display font-bold tabular-nums">{f.place}</span>
                <span className="min-w-0 flex-1 font-semibold">{f.name}</span>
                <span className="font-semibold tabular-nums">{f.score}</span>
              </li>
            ))}
          </ol>
        )}
    </section>
  );
}

/** A new club's page: the three things that make it come alive, not a wall of zeros. */
function Start({ page, leads }: { page: ClubPage; leads: boolean }) {
  const steps = [
    leads && { title: "Bring people in", text: "Make an invite link and drop it in your group chat. They join in the browser, on any phone.", href: `/clubs/${page.club.slug}/manage`, go: "Make an invite link" },
    { title: "Add the hikes you’ve already done", text: "Bring them in from AllTrails, Garmin, Gaia, HiiKER or Strava. Nothing is shared until you say so.", href: "/import", go: "Import hikes" },
    { title: "Choose what the club sees", text: "With your name, without it, or nothing at all.", href: `/settings#${page.club.slug}`, go: "Choose" },
  ].filter((s) => !!s);
  return (
    <Section note="The board, totals and trails appear here as soon as the first hikes come in." title="Get the club moving">
      <ol className="grid gap-4 md:grid-cols-3">
        {steps.map((s) => (
          <li className={cn(CARD, "flex flex-col items-start justify-between gap-6 p-6")} key={s.title}>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-[1.3rem] leading-tight tracking-[-0.02em]">{s.title}</h3>
              <p className="mt-1 max-w-[52ch] text-[15px] text-muted-ink leading-relaxed">{s.text}</p>
            </div>
            <Link className={buttonClass("plain")} href={s.href}>
              {s.go}
            </Link>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function show(row: BoardRow, m: Metric, u: Units) {
  return m === "gain_m" ? climb(row.gain_m, u) : m === "km" ? distance(row.km, u) : m === "hikes" ? plural(row.hikes, "hike") : plural(row.trails, "trail");
}

function Board({ club, period }: { club: string; period: Period }) {
  const units = useUnits();
  const [metric, setMetric] = useState<Metric>("gain_m");
  const [all, setAll] = useState(false);
  const board = useLoad(`${club}:${period}:${metric}`, () => clubBoard(club, period, metric));
  const rows = board.data ?? [];
  const top = Math.max(1, ...rows.map((r) => Number(r[metric])));
  const rest = rows.length >= 3 ? rows.slice(3) : rows;
  const listed = all ? rest : rest.filter((r, i) => i < 7 || r.is_me);
  return (
    <Section action={<Tabs label="Rank by" onChange={setMetric} options={METRICS} value={metric} />} title="Leaderboard">
      {board.loading ? (
        <Bones rows={5} />
      ) : board.error && !board.data ? (
        <Notice action={<Button look="plain" onClick={board.reload}>Try again</Button>} tone="bad">
          {board.error}
        </Notice>
      ) : rows.length === 0 ? (
        <p className={cn(CARD, "p-6 text-muted-ink")}>No one is on the board for this stretch of time yet. Hikes by members who share their name show up here.</p>
      ) : (
        <div aria-busy={board.stale} className={cn(CARD, "overflow-hidden transition-opacity", board.stale && "opacity-60")}>
          {rows.length >= 3 && (
            <div className="bg-[linear-gradient(180deg,#f0dcb8,#f7eedd)] px-3 pt-7 sm:px-8">
              <Podium people={rows.slice(0, 3).map((r) => ({ id: r.user_id, name: r.display_name, avatar: r.avatar_path, place: r.place, part: Number(r[metric]) / top, value: show(r, metric, units), me: r.is_me }))} />
            </div>
          )}
          <ol className="divide-y divide-line border-line border-t">
            <AnimatePresence initial={false}>
              {listed.map((r) => (
                <motion.li animate={{ opacity: 1 }} className={cn("relative flex items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-6", r.is_me && "bg-[#f6ecd8]")} exit={{ opacity: 0 }} initial={{ opacity: 0 }} key={r.user_id} layout="position" transition={{ type: "spring", duration: 0.55, bounce: 0.12 }}>
                  <span className="w-7 shrink-0 text-center font-display font-extrabold text-[1.2rem] tabular-nums">{r.place}</span>
                  <Face name={r.display_name} path={r.avatar_path} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate font-semibold">
                        {r.display_name}
                        {r.is_me && <span className="font-normal text-muted-ink"> (you)</span>}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums">{show(r, metric, units)}</span>
                    </span>
                    <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-raised">
                      <motion.span animate={{ width: `${Math.max(2, (Number(r[metric]) / top) * 100)}%` }} className="block h-full rounded-full bg-climb" initial={{ width: 0 }} transition={{ type: "spring", duration: 0.9, bounce: 0.1 }} />
                    </span>
                  </span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
          {rest.length > listed.length && (
            <div className="border-line border-t p-4 text-center">
              <Button look="plain" onClick={() => setAll(true)}>
                Show all {count(rows.length)}
              </Button>
            </div>
          )}
        </div>
      )}
    </Section>
  );
}

function Recent({ page, units }: { page: ClubPage; units: Units }) {
  const recent = page.recent ?? [];
  return (
    <Section title="Latest hikes">
      {recent.length === 0 ? (
        <p className={cn(CARD, "p-6 text-muted-ink")}>Hikes show here from members who share their name and trails.</p>
      ) : (
        <ul className={cn(CARD, "divide-y divide-line")}>
          {recent.slice(0, 7).map((r, i) => (
            <motion.li
              className="flex gap-3.5 px-5 py-4"
              initial={{ opacity: 0, y: 14 }}
              key={`${r.username}-${r.trail_id}-${r.day}-${i}`}
              transition={{ duration: 0.45, delay: i * 0.05, ease: [0.23, 1, 0.32, 1] }}
              animate={{ opacity: 1, y: 0 }}
            >
              <Face name={r.display_name} path={r.avatar_path} />
              <div className="min-w-0">
                <p className="text-[14.5px] text-muted-ink leading-snug">
                  <span className="font-semibold text-ink">{r.display_name}</span>, {shortDate(r.day)}
                </p>
                <p className="mt-0.5 font-display font-bold text-[1.08rem] leading-snug tracking-[-0.01em]">{r.trail}</p>
                <p className="mt-0.5 text-[14.5px] text-muted-ink tabular-nums">
                  {distance(r.km, units)}, {climb(r.gain_m, units)} up
                </p>
              </div>
            </motion.li>
          ))}
        </ul>
      )}
    </Section>
  );
}

const FEW = 5;

/** The trails' own shapes, which anyone signed in can read. Visitors get height rings. */
function useShapes(ids: string[], on: boolean) {
  const key = on && ids.length ? ids.join() : null;
  const got = useLoad(key, async () => {
    const { data, error } = await supabase().from("trails_api").select("id,path,elevation_profile").in("id", ids);
    if (error) throw error;
    return new Map((data as TrailShape[]).map((t) => [t.id, t]));
  });
  return got.data;
}

/** Stretches cards so a short list leaves no holes in the grid. */
function fill(i: number, n: number): string | undefined {
  if (n === 1) return "lg:col-span-4";
  if (i === 0) return undefined;
  if (n === 2) return "col-span-2 lg:row-span-2";
  if (n === 3) return "lg:col-span-2";
  return n % 2 === 0 && i === n - 1 ? "col-span-2" : undefined;
}

function Trails({ page }: { page: ClubPage }) {
  const [all, setAll] = useState(false);
  const trails = page.trails ?? [];
  const shown = trails.slice(0, all ? 24 : FEW);
  const shapes = useShapes(shown.map((t) => t.id), page.role !== null);
  if (!trails.length) return null;
  return (
    <Section title="Where the club hikes">
      <ul className="grid grid-cols-2 gap-3 sm:auto-rows-fr sm:gap-4 lg:grid-cols-4">
        {shown.map((t, i) => (
          <TrailCard big={i === 0} className={fill(i, shown.length)} key={t.id} km={t.km} name={t.name} people={t.people} region={t.region} shape={shapes?.get(t.id)} />
        ))}
      </ul>
      {all && trails.length > shown.length && (
        <ul className="mt-6 grid gap-x-14 sm:grid-cols-2">
          {trails.slice(shown.length).map((t) => (
            <li className="flex items-baseline justify-between gap-4 border-line border-b py-3" key={t.id}>
              <span className="min-w-0 font-semibold">{t.name}</span>
              <span className="shrink-0 text-[15px] tabular-nums">{plural(t.people, "person", "people")}</span>
            </li>
          ))}
        </ul>
      )}
      {trails.length > FEW && !all && (
        <Button className="mt-5" look="plain" onClick={() => setAll(true)}>
          Show all {count(trails.length)}
        </Button>
      )}
    </Section>
  );
}

function About({ page }: { page: ClubPage }) {
  const { description, website } = page.club;
  if (!description && !website) return null;
  return (
    <Section title="About the club">
      {description && <p className="max-w-[34ch] whitespace-pre-line break-words font-display font-bold text-[clamp(1.3rem,2.6vw,1.9rem)] leading-[1.25] tracking-[-0.02em] sm:max-w-[44ch]">{description}</p>}
      {website && (
        <p className="mt-4">
          <a className="break-all font-medium underline underline-offset-4" href={website} rel="noopener noreferrer nofollow ugc" target="_blank">
            {website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
          </a>
        </p>
      )}
    </Section>
  );
}

function Visitor({ page, asked, reload }: { page: ClubPage; asked: ClubPage["asked"]; reload: () => void }) {
  const { club } = page;
  return (
    <>
      <About page={page} />
      <Section id="join" title={asked ? "Joining" : club.joining === "invite" ? "Joining is by invite" : `Join ${club.name}`}>
        {asked === "requested" ? (
          <Notice>You’ve asked to join. The club’s leaders will answer.</Notice>
        ) : asked === "removed" ? (
          <Notice>You can’t join this club.</Notice>
        ) : club.joining === "invite" ? (
          <p className="max-w-[56ch] text-muted-ink leading-relaxed">Ask someone in the club to send you its invite link.</p>
        ) : (
          <Join asks={club.joining === "approval"} name={club.name} onJoined={reload} slug={club.slug} />
        )}
      </Section>
      <Trails page={page} />
    </>
  );
}
