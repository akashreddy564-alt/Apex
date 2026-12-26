"use client";

import Link from "next/link";
import { useState } from "react";

import { confirmOuting } from "@/lib/outings";
import { useAccount } from "@/lib/session";
import { plain, rpc, supabase } from "@/lib/supabase";
import { climb, distance, plural, shortDate, useUnits } from "@/lib/units";
import { useLoad } from "@/lib/useLoad";
import { CARD, HEAD } from "@/components/club/parts/bits";
import { MiniPoster } from "@/components/club/parts/poster";
import { cn } from "@/lib/utils";

import { History, type Summary } from "./history";
import { Bones, Button, buttonClass, Notice } from "./ui";

interface Hike {
  log_id: string;
  name: string;
  region: string;
  hiked_at: string | null;
  km: number;
  gain_m: number;
  source: "recorded" | "import" | "logged" | "confirmed";
  platform: string | null;
  score: number | null;
}
const FROM: Record<string, string> = { alltrails: "AllTrails", garmin: "Garmin", gaia: "Gaia GPS", hiiker: "HiiKER", strava: "Strava", apple: "Apple Health", other: "a file" };
const PAGE = 50;

export function Dashboard() {
  const { profile } = useAccount();
  const summary = useLoad(profile && `summary:${profile.id}`, () => rpc<Summary>("my_hiking_summary"));
  if (summary.loading) return <Bones rows={5} />;
  if (!summary.data)
    return (
      <Notice action={<Button look="plain" onClick={summary.reload}>Try again</Button>} tone="bad">
        {summary.error}
      </Notice>
    );
  if (summary.data.hikes === 0)
    return (
      <div className={cn(CARD, "overflow-hidden")}>
        <MiniPoster className="h-40 sm:h-52" seed="first hikes" />
        <div className="p-6 sm:p-9">
        <h2 className="font-display font-bold text-[1.5rem] tracking-[-0.02em]">No hikes here yet</h2>
        <p className="mt-2 max-w-[54ch] text-muted-ink leading-relaxed">Bring in the ones you’ve already done from AllTrails, Garmin, Gaia or Strava. Hikes you record in the Apex app show up here too.</p>
        <Link className={buttonClass("main", "mt-5")} href="/import">
          Import hikes
        </Link>
        </div>
      </div>
    );
  return (
    <>
      <History summary={summary.data} />
      <Hikes onChange={summary.reload} total={summary.data.hikes} />
    </>
  );
}

function Hikes({ total, onChange }: { total: number; onChange: () => void }) {
  const { profile } = useAccount();
  const units = useUnits();
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const hikes = useLoad(`hikes:${profile?.id}:${shown}`, async () => {
    const parts = await Promise.all(Array.from({ length: Math.ceil(shown / PAGE) }, (_, i) => rpc<Hike[]>("my_hikes", { p_limit: PAGE, p_offset: i * PAGE })));
    return parts.flat();
  });
  const kept = useLoad(`kept:${profile?.id}`, async () => {
    const { data, error: failed } = await supabase().from("club_hike_opt_outs").select("log_id");
    if (failed) throw failed;
    return new Set((data as { log_id: string }[]).map((r) => r.log_id));
  });

  async function keep(id: string, out: boolean) {
    setBusy(id);
    setError(null);
    try {
      await rpc("keep_hike_from_clubs", { p_log: id, p_keep: out });
      kept.reload();
    } catch (e) {
      setError(plain(e));
    }
    setBusy(null);
  }

  /** Works after leaving the club too, when its own pages are gone. */
  async function takeBack(outing: string) {
    setBusy(outing);
    setError(null);
    try {
      await confirmOuting(outing, false);
      hikes.reload();
      onChange();
    } catch (e) {
      setError(plain(e));
    }
    setBusy(null);
  }

  return (
    <section className="mt-14">
      <h2 className={HEAD}>Every hike</h2>
      <p className="mt-1 max-w-[60ch] text-[15px] text-muted-ink leading-relaxed">Only you see this list. If you share hikes with a club, you can still keep any single one out.</p>
      {error && (
        <div className="mt-4">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}
      <div className="mt-5">
        {hikes.loading ? (
          <Bones rows={6} />
        ) : !hikes.data ? (
          <Notice action={<Button look="plain" onClick={hikes.reload}>Try again</Button>} tone="bad">
            {hikes.error}
          </Notice>
        ) : (
          <ul className={cn(CARD, "divide-y divide-line px-4 sm:px-6")}>
            {hikes.data.map((h) => {
              const out = kept.data?.has(h.log_id) ?? false;
              return (
                <li className="flex flex-wrap items-center gap-x-5 gap-y-1 py-3.5" key={h.log_id}>
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="break-words font-semibold">{h.name}</p>
                    <p className="text-[14px] text-muted-ink">
                      {[h.hiked_at ? shortDate(h.hiked_at) : "No date", h.region, h.source === "import" ? `from ${FROM[h.platform ?? "other"] ?? "a file"}` : h.source === "logged" ? "added by hand" : h.source === "confirmed" ? `confirmed with ${h.platform}` : null].filter(Boolean).join(", ")}
                    </p>
                  </div>
                  <p className="text-[15px] tabular-nums sm:w-52 sm:text-right">
                    {h.source === "confirmed" ? <span className="text-muted-ink">Not measured</span> : `${distance(h.km, units)}, ${climb(h.gain_m, units)}`}
                  </p>
                  {h.source !== "logged" && h.source !== "confirmed" && h.hiked_at ? (
                    <button
                      aria-label={`${out ? "Let clubs count" : "Keep out of clubs:"} ${h.name}`}
                      className="min-h-11 w-32 text-left text-[14px] text-muted-ink underline underline-offset-4 disabled:opacity-50 sm:text-right"
                      disabled={busy === h.log_id || !kept.data}
                      onClick={() => keep(h.log_id, !out)}
                      type="button"
                    >
                      {out ? "Let clubs count it" : "Keep out of clubs"}
                    </button>
                  ) : h.source === "confirmed" ? (
                    <button
                      aria-label={`I wasn’t there: ${h.name}`}
                      className="min-h-11 w-32 text-left text-[14px] text-muted-ink underline underline-offset-4 disabled:opacity-50 sm:text-right"
                      disabled={busy === h.log_id}
                      onClick={() => takeBack(h.log_id)}
                      type="button"
                    >
                      I wasn’t there
                    </button>
                  ) : (
                    <span className="hidden w-32 sm:block" />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {hikes.data && total > hikes.data.length && (
        <Button busy={hikes.stale} className="mt-5" look="plain" onClick={() => setShown(shown + PAGE)}>
          {hikes.stale ? "Loading…" : `Show more (${plural(total - hikes.data.length, "hike")} left)`}
        </Button>
      )}
    </section>
  );
}
