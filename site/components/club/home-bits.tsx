"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, Confirm, Notice, Tabs } from "@/components/account/ui";
import type { Sum, Wants } from "@/lib/club";
import { count, dayName, distanceValue, useUnits } from "@/lib/units";
import { useDo } from "@/lib/useDo";
import { wantsLine } from "@/lib/words";

/** A date in the reader's own browser, so the year shows only when it isn't this one. */
export function Day({ day }: { day: string }) {
  return (
    <time dateTime={day} suppressHydrationWarning>
      {dayName(day)}
    </time>
  );
}

export function SearchLine({ wants }: { wants: Wants }) {
  return <span className="mt-0.5 block text-[14.5px] text-muted-ink">{wantsLine(wants, useUnits())}</span>;
}

const Big = ({ value, label }: { value: string; label: string }) => (
  <div className="flex flex-col-reverse gap-1">
    <dt className="text-[15px] text-muted-ink">{label}</dt>
    <dd className="font-display font-extrabold text-[clamp(1.9rem,6vw,2.9rem)] leading-none tracking-[-0.035em] tabular-nums">{value}</dd>
  </div>
);

export function Sums({ all, year }: { all: Sum; year: Sum }) {
  const [when, setWhen] = useState<"year" | "all">(year.hikes ? "year" : "all");
  const u = useUnits();
  const s = when === "year" ? year : all;
  const unit = u === "mi" ? "miles" : "kilometers";
  return (
    <div className="mt-4">
      <Tabs label="Which outings" onChange={setWhen} options={[{ id: "year", label: "This year" }, { id: "all", label: "Since joining Apex" }]} value={when} />
      <dl className="mt-6 flex flex-wrap gap-x-12 gap-y-6">
        <Big label={s.hikes === 1 ? "club outing" : "club outings"} value={count(s.hikes)} />
        <Big label={`route ${unit}`} value={distanceValue(s.route_m / 1000, u)} />
        {s.told > 0 && <Big label={`${u === "mi" ? "participant-miles" : "participant-kilometers"} reported`} value={distanceValue(s.participant_m / 1000, u)} />}
      </dl>
      <p className="mt-4 max-w-[62ch] text-[14.5px] text-muted-ink leading-relaxed">
        Outings a leader has closed, each counted once.{" "}
        {s.told > 0 ? `Participant-${unit} add up what members said they walked, for the ${s.told === 1 ? "one outing" : `${count(s.told)} outings`} with at least five answers. It isn’t an attendance record.` : "What members walked shows once five of them have answered for the same outing."} Nobody’s own hikes are in here.
      </p>
    </div>
  );
}

export function Offer({ club, name }: { club: string; name: string }) {
  const { run, busy, error } = useDo();
  return (
    <section aria-label="An offer" className="rounded-2xl bg-white p-5 ring-2 ring-climb sm:p-6">
      <h2 className="font-display font-bold text-[1.3rem] tracking-[-0.02em]">You’ve been asked to take over {name}</h2>
      <p className="mt-2 max-w-[60ch] text-[15.5px] leading-relaxed">You’d be its owner: you choose the admins, and only you can close the club. The owner now becomes an admin. Nothing changes unless you say yes.</p>
      {error && (
        <div className="mt-4">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <Button busy={busy === "yes"} disabled={!!busy} onClick={() => run("answer_club_offer", { p_club: club, p_yes: true }, "yes")}>
          Yes, I’ll run it
        </Button>
        <Button busy={busy === "no"} disabled={!!busy} look="plain" onClick={() => run("answer_club_offer", { p_club: club, p_yes: false }, "no")}>
          No, thanks
        </Button>
      </div>
    </section>
  );
}

export function LeaveClub({ id, name }: { id: string; name: string }) {
  const { run, error } = useDo();
  const router = useRouter();
  return (
    <div className="border-line border-t pt-6">
      {error && (
        <div className="mb-4">
          <Notice tone="bad">{error}</Notice>
        </div>
      )}
      <Confirm
        ask={`You won’t see ${name}’s routes or outings any more. Your answers stop counting, and your saved routes there are forgotten. Your own hikes and rankings stay as they are. To come back, you’d ask again.`}
        onYes={async () => {
          if ((await run("leave_club", { p_club: id })).ok) router.replace("/clubs");
        }}
        yes="Leave the club"
      >
        Leave this club
      </Confirm>
    </div>
  );
}
