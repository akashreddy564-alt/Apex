"use client";

import { Check, Choice } from "@/components/account/ui";
import type { ShareChoice } from "@/lib/clubs";

const DELAYS = [
  { hours: 24, label: "The next day" },
  { hours: 72, label: "3 days later" },
  { hours: 168, label: "A week later" },
];

/** What a club gets to know about someone's hikes. `value` is null until they choose. */
export function ShareForm({ value, onChange, club, name = "how" }: { value: ShareChoice | null; onChange: (c: ShareChoice) => void; club: string; name?: string }) {
  const pick = (how: ShareChoice["how"]) => onChange({ past: false, imports: false, delay: 24, ...value, how });
  const how = value?.how;
  return (
    <fieldset>
      <legend className="font-display font-bold text-[1.3rem] tracking-[-0.02em]">What do you want to share?</legend>
      <p className="mt-1.5 text-[15px] text-muted-ink leading-relaxed">
        Clubs never see your routes, where you started, or what time you were out. Members can see you’re in the club, whatever you pick. You can change this any time.
      </p>
      <div className="mt-4 border-line border-y">
        <Choice checked={how === "named"} name={name} onChange={() => pick("named")} title="My hikes, with my name" value="named">
          You’re on the board. Members see your totals and which trails you hiked.
        </Choice>
        <Choice checked={how === "quiet"} name={name} onChange={() => pick("quiet")} title="My hikes, without my name" value="quiet">
          Your distance and climb count in the club’s totals in months when at least three people sharing this way recorded or imported a hike. Your hikes never show your name or trails, though people who know you may guess.
        </Choice>
        <Choice checked={how === "off"} name={name} onChange={() => pick("off")} title="Nothing for now" value="off">
          You’re in {club} and can look around. None of your hikes count.
        </Choice>
      </div>
      {value && how !== "off" && (
        <div className="mt-4 space-y-1">
          <Check checked={value.past} onChange={(past) => onChange({ ...value, past })}>
            Include hikes from before today
          </Check>
          <Check checked={value.imports} onChange={(imports) => onChange({ ...value, imports })}>
            Include hikes I bring in from other apps
          </Check>
          <label className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[15px]">
            New hikes show up in the club
            <select className="min-h-11 rounded-lg border border-ink/30 bg-white px-3 text-[16px]" onChange={(e) => onChange({ ...value, delay: Number(e.target.value) })} value={value.delay}>
              {(DELAYS.some((d) => d.hours === value.delay) ? DELAYS : [...DELAYS, { hours: value.delay, label: `${value.delay} hours later` }]).map((d) => (
                <option key={d.hours} value={d.hours}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          {how === "named" && <p className="text-[15px] text-muted-ink leading-relaxed">Club hikes are different: say you were on one and members see your name on it right away.</p>}
        </div>
      )}
    </fieldset>
  );
}
