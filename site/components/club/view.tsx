"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import { Bones, Button, buttonClass, Face, Notice, Tabs } from "@/components/account/ui";
import TopoBackground from "@/components/kokonutui/topo-background";
import { clubBoard, clubPage, fromShare, type BoardRow, type ClubPage, type Metric, type Period } from "@/lib/clubs";
import { countReturn, countStep } from "@/lib/count";
import { useAccount } from "@/lib/session";
import { pictureUrl } from "@/lib/supabase";
import { climb, climbUnit, climbValue, count, distance, distanceValue, plural, shortDate, useUnits, type Units, roughClimb, roughDistance } from "@/lib/units";
import { useLoad } from "@/lib/useLoad";
import { cn } from "@/lib/utils";

import { Join } from "./join";
import { Outings } from "./outings";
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

  return (
    <>
      <Sky cover={cover} seed={seedOf(club.slug)}>
        <div className={cn("mx-auto flex w-full max-w-6xl flex-col justify-end px-5 pt-10 sm:px-8 sm:pt-14", cover ? "pb-0" : "", ridge ? "min-h-[300px]" : "min-h-[220px] pb-10")}>
          <div className={cn("w-fit max-w-full", cover && "bg-paper px-5 py-5 sm:px-7 sm:py-6")}>
            <h1 className="break-words font-display font-extrabold text-[clamp(2.2rem,6.4vw,4.4rem)] leading-[0.95] tracking-[-0.035em] text-ink">{club.name}</h1>
            {(club.region || club.members !== undefined) && (
              <p className="mt-3 text-[1.05rem] text-ink/80">
                {club.region}
                {club.region && club.members !== undefined && ", "}
                {club.members !== undefined && plural(club.members, "member")}
              </p>
            )}
            {role && (
              <div className="mt-5 flex flex-wrap gap-2">
                {leads && (
                  <Link className={buttonClass()} href={`/clubs/${club.slug}/manage`}>
                    Invite and manage
                  </Link>
                )}
                <Link className={buttonClass("plain", "bg-paper/80")} href={`/settings#${club.slug}`}>
                  What I share
                </Link>
              </div>
            )}
          </div>
          {ridge && <div className="h-24 sm:h-20" />}
        </div>
        {ridge && <Ridge className="-mb-px" weeks={weeks} />}
      </Sky>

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

const seedOf = (text: string) => Array.from(text).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);

function Sky({ cover, seed, children }: { cover: string | null; seed: number; children: ReactNode }) {
  if (cover)
    return (
      <div className="relative isolate overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element -- resized before it was uploaded */}
        <img alt="" className="absolute inset-0 -z-10 size-full object-cover" src={cover} />
        {children}
      </div>
    );
  return (
    <TopoBackground className="block min-h-0 bg-raised/50 text-climb" interactive={false} interval={30} seed={seed} speed={0}>
      <div className="relative z-10 text-ink">{children}</div>
    </TopoBackground>
  );
}

/** The skyline stands on this: the club's numbers for the time you pick. */
function Band({ page, period, setPeriod, stale }: { page: ClubPage; period: Period; setPeriod: (p: Period) => void; stale: boolean }) {
  const units = useUnits();
  const t = page.totals;
  const visitor = page.role === null;
  const facts = t
    ? [
        { label: "Climbed", value: (visitor ? roughClimb : climbValue)(t.gain_m, units), unit: climbUnit(units) },
        { label: "Hiked", value: (visitor ? roughDistance : distanceValue)(t.km, units), unit: units },
        { label: t.hikes === 1 ? "Hike" : "Hikes", value: count(t.hikes) },
        { label: t.people === 1 ? "Person out" : "People out", value: count(t.people) },
        { label: t.trails === 1 ? "Trail" : "Trails", value: count(t.trails) },
      ]
    : [];
  return (
    <section aria-label="Club totals" className="relative -mt-px bg-forest text-paper">
      <div className="mx-auto max-w-6xl px-5 pt-5 pb-9 sm:px-8">
        <div aria-label="Time" className="-mx-3 flex overflow-x-auto" role="group">
          {PERIODS.map((p) => (
            <button
              aria-pressed={period === p.id}
              className="min-h-11 shrink-0 whitespace-nowrap border-transparent border-b-2 px-3 font-medium text-[15px] text-paper/75 hover:text-paper focus-visible:outline-paper aria-pressed:border-paper aria-pressed:text-paper"
              key={p.id}
              onClick={() => setPeriod(p.id)}
              type="button"
            >
              {p.label}
            </button>
          ))}
        </div>
        {t ? (
          <>
            <dl aria-busy={stale} className={cn("mt-6 grid grid-cols-2 gap-x-6 gap-y-6 transition-opacity sm:grid-cols-[1.7fr_1.3fr_1fr_1fr_1fr]", stale && "opacity-50")}>
              {facts.map((f, i) => (
                <div className={cn("flex flex-col-reverse justify-end", i === 0 && "col-span-2 sm:col-span-1")} key={f.label}>
                  <dt className="mt-1 text-[15px] text-paper/75">{f.label}</dt>
                  <dd className={cn("whitespace-nowrap font-display font-extrabold leading-none tracking-[-0.03em]", i === 0 ? "text-[clamp(2.6rem,11vw,3.9rem)] sm:text-[clamp(2.4rem,5vw,3.9rem)]" : "text-[clamp(1.7rem,7vw,2.5rem)] sm:self-start sm:pt-[0.35em] sm:text-[clamp(1.6rem,3.2vw,2.5rem)]")}>
                    {f.value}
                    {f.unit && <span className="ml-1.5 font-bold text-[0.45em] tracking-normal">{f.unit}</span>}
                  </dd>
                </div>
              ))}
            </dl>
            {visitor && <p className="mt-6 text-[15px] text-paper/85">Rounded for visitors, and only people who share with their name.</p>}
            {!visitor && period === "week" && <p className="mt-6 text-[15px] text-paper/85">Weeks count people who share with their name.</p>}
            <Compare pace={page.pace} total={t.gain_m} period={period} units={units} />
          </>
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

function Section({ title, note, children, action }: { title: string; note?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="mt-14">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h2 className="font-display font-bold text-[1.7rem] leading-tight tracking-[-0.025em]">{title}</h2>
          {note && <p className="mt-1 max-w-[58ch] text-[15px] text-muted-ink leading-relaxed">{note}</p>}
        </div>
        {action}
      </div>
      <div className="mt-5">{children}</div>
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
        <div className="grid gap-x-14 lg:grid-cols-[1.55fr_1fr]">
          <div className="min-w-0">
            <Board club={page.club.id} key={page.club.id} period={period} />
          </div>
          <div className="min-w-0">
            <Recent page={page} units={units} />
          </div>
        </div>
      )}
      <Outings club={page.club.id} leads={leads} period={fresh ? "all" : period} slug={page.club.slug} />
      <Trails page={page} units={units} />
      {!!page.favorites?.length && (
        <Section note="Ranked by members who share their trails. A trail needs three other people who ranked it, and nobody’s own ranking is shown." title="The club’s favorites">
          <ol className="grid gap-x-14 sm:grid-cols-2">
            {page.favorites.slice(0, 10).map((f) => (
              <li className="flex items-baseline gap-4 border-line border-b py-3" key={f.trail_id}>
                <span className="w-7 shrink-0 font-display font-bold text-[1.15rem] tabular-nums">{f.place}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{f.trail_name}</span>
                  <span className="block text-[14px] text-muted-ink">{f.region}</span>
                </span>
                <span className="font-semibold tabular-nums">{Number(f.avg_score).toFixed(1)}</span>
              </li>
            ))}
          </ol>
        </Section>
      )}
      <About page={page} />
    </>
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
      <ol className="border-line border-t">
        {steps.map((s) => (
          <li className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-line border-b py-5" key={s.title}>
            <div className="min-w-0 flex-1 basis-72">
              <h3 className="font-semibold text-[17px]">{s.title}</h3>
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
  const shown = all ? rows : rows.filter((r, i) => i < 10 || r.is_me);
  return (
    <Section action={<Tabs label="Rank by" onChange={setMetric} options={METRICS} value={metric} />} title="Leaderboard">
      {board.loading ? (
        <Bones rows={5} />
      ) : board.error && !board.data ? (
        <Notice action={<Button look="plain" onClick={board.reload}>Try again</Button>} tone="bad">
          {board.error}
        </Notice>
      ) : rows.length === 0 ? (
        <p className="border-line border-y py-6 text-muted-ink">No one is on the board for this stretch of time yet. Hikes by members who share their name show up here.</p>
      ) : (
        <>
          <ol aria-busy={board.stale} className={cn("border-line border-t transition-opacity", board.stale && "opacity-50")}>
            {shown.map((r) => (
              <li className={cn("relative flex items-center gap-3 border-line border-b py-3 sm:gap-4", r.is_me && "bg-white px-3 sm:-mx-3")} key={r.user_id}>
                <span className="w-8 shrink-0 text-center font-display font-extrabold text-[1.35rem] tabular-nums">{r.place}</span>
                <Face name={r.display_name} path={r.avatar_path} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-semibold">
                      {r.display_name}
                      {r.is_me && <span className="font-normal text-muted-ink"> (you)</span>}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{show(r, metric, units)}</span>
                  </span>
                  <span aria-hidden className="mt-2 block h-[5px] bg-raised">
                    <span className="block h-full rounded-r-[3px] bg-climb" style={{ width: `${Math.max(1, (Number(r[metric]) / top) * 100)}%` }} />
                  </span>
                </span>
              </li>
            ))}
          </ol>
          {rows.length > shown.length && (
            <Button className="mt-4" look="plain" onClick={() => setAll(true)}>
              Show all {count(rows.length)}
            </Button>
          )}
        </>
      )}
    </Section>
  );
}

function Recent({ page, units }: { page: ClubPage; units: Units }) {
  const recent = page.recent ?? [];
  return (
    <Section title="Latest hikes">
      {recent.length === 0 ? (
        <p className="border-line border-y py-6 text-muted-ink">Hikes show here from members who share their name and trails.</p>
      ) : (
        <ul className="border-line border-t">
          {recent.slice(0, 8).map((r, i) => (
            <li className="border-line border-b py-3" key={`${r.username}-${r.trail_id}-${r.day}-${i}`}>
              <p className="font-semibold leading-snug">{r.trail}</p>
              <p className="mt-0.5 text-[14px] text-muted-ink leading-snug">
                {r.display_name}, {shortDate(r.day)}
              </p>
              <p className="mt-0.5 text-[14px] text-muted-ink tabular-nums">
                {distance(r.km, units)}, {climb(r.gain_m, units)} up
              </p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Trails({ page, units }: { page: ClubPage; units: Units }) {
  const [all, setAll] = useState(false);
  const trails = page.trails ?? [];
  if (!trails.length) return null;
  return (
    <Section title="Where the club hikes">
      <ul className="grid gap-x-14 sm:grid-cols-2">
        {trails.slice(0, all ? undefined : 8).map((t) => (
          <li className="flex items-baseline justify-between gap-4 border-line border-b py-3" key={t.id}>
            <span className="min-w-0">
              <span className="block font-semibold">{t.name}</span>
              <span className="block text-[14px] text-muted-ink">
                {t.region ? `${t.region}, ` : ""}
                {distance(t.km, units)}
              </span>
            </span>
            <span className="shrink-0 text-right text-[15px] tabular-nums">{plural(t.people, "person", "people")}</span>
          </li>
        ))}
      </ul>
      {trails.length > 8 && !all && (
        <Button className="mt-4" look="plain" onClick={() => setAll(true)}>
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
      {description && <p className="max-w-[62ch] whitespace-pre-line break-words text-[1.05rem] leading-relaxed">{description}</p>}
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
  const units = useUnits();
  const { club } = page;
  return (
    <>
      <About page={page} />
      <Section title={asked ? "Joining" : club.joining === "invite" ? "Joining is by invite" : `Join ${club.name}`}>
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
      <Trails page={page} units={units} />
    </>
  );
}
