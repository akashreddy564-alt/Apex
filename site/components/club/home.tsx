"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Gate } from "@/components/account/gate";
import { Page } from "@/components/account/shell";
import { Bones, Button, buttonClass, inputClass, Notice } from "@/components/account/ui";
import { myClubs } from "@/lib/clubs";
import { useAccount } from "@/lib/session";
import { pictureUrl } from "@/lib/supabase";
import { plural } from "@/lib/units";
import { useLoad } from "@/lib/useLoad";

export function ClubsHome() {
  const { state } = useAccount();
  if (state === "out") return <Welcome />;
  return (
    <Page action={state === "in" && <Link className={buttonClass()} href="/clubs/create">Start a club</Link>} title="Your clubs">
      <Gate>
        <Mine />
      </Gate>
    </Page>
  );
}

function Welcome() {
  return (
    <>
      <div className="relative isolate">
        <div aria-hidden className="absolute inset-0 -z-10 bg-[url(/photos/mount-rainier.jpg)] bg-cover bg-[50%_38%] sm:bg-[50%_20%]" />
        <div className="mx-auto flex min-h-[min(74svh,640px)] max-w-6xl items-end px-0 sm:px-8 sm:pb-10">
          <div className="w-full bg-paper px-5 pt-8 pb-9 sm:max-w-xl sm:px-9">
            <h1 className="font-display font-extrabold text-[clamp(2.4rem,8vw,4rem)] leading-[0.95] tracking-[-0.035em]">Your club’s hikes, in one place</h1>
            <p className="mt-5 text-[1.08rem] text-muted-ink leading-relaxed [text-wrap:pretty]">
              Everyone keeps tracking however they like. Apex adds it up: what the club climbed, who’s been out, and which trails you all come back to.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link className={buttonClass()} href="/clubs/create">
                Start a club
              </Link>
              <Link className={buttonClass("plain")} href="/sign-in?next=/clubs">
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="mt-14 grid gap-x-14 gap-y-10 lg:grid-cols-[1.4fr_1fr]">
          <section>
            <h2 className="font-display font-bold text-[1.7rem] tracking-[-0.025em]">How it works</h2>
            <dl className="mt-5 border-line border-t">
              {[
                ["Join in a browser", "Open the club’s link on any phone or computer. No app to install."],
                ["Bring the hikes you have", "Import the files you can already download from AllTrails, Garmin, Gaia, HiiKER and Strava, one or hundreds at a time."],
                ["Share as much as you like", "With your name, without it, or nothing. The club never sees your routes or where you started."],
              ].map(([t, d]) => (
                <div className="border-line border-b py-5" key={t}>
                  <dt className="font-semibold text-[17px]">{t}</dt>
                  <dd className="mt-1 max-w-[56ch] text-muted-ink leading-relaxed">{d}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section>
            <h2 className="font-display font-bold text-[1.7rem] tracking-[-0.025em]">Have an invite?</h2>
            <div className="mt-5">
              <TypeCode />
            </div>
          </section>
        </div>
        <p className="mt-12 text-[13px] text-muted-ink">
          Photo: Mount Rainier by Walter Siegmund,{" "}
          <a className="underline underline-offset-2" href="https://commons.wikimedia.org/wiki/File:Mount_Rainier_5917.JPG">
            CC BY-SA 3.0
          </a>
          , cropped.
        </p>
      </div>
    </>
  );
}

function TypeCode() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const code = text.trim().replace(/[?#].*$/, "").split("/").filter(Boolean).pop()?.toUpperCase() ?? "";
        if (/^[A-HJ-NP-Z2-9]{10}$/.test(code)) router.push(`/join/${code}`);
        else setError("Paste the whole link, or the 10 letters and numbers at its end.");
      }}
    >
      <label className="block font-semibold text-[15px]" htmlFor="invite">
        Invite link or code
      </label>
      <div className="mt-2 flex gap-2">
        <input aria-describedby={error ? "invite-error" : undefined} aria-invalid={!!error || undefined} autoCapitalize="none" autoComplete="off" className={inputClass} id="invite" onChange={(e) => setText(e.target.value)} spellCheck={false} value={text} />
        <Button type="submit">Open</Button>
      </div>
      {error && (
        <p className="mt-2 font-medium text-[14px] text-d5" id="invite-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function Mine() {
  const { profile } = useAccount();
  const clubs = useLoad(profile && `clubs:${profile.id}`, myClubs);
  if (clubs.loading) return <Bones />;
  if (!clubs.data)
    return (
      <Notice action={<Button look="plain" onClick={clubs.reload}>Try again</Button>} tone="bad">
        {clubs.error}
      </Notice>
    );
  return (
    <div className="grid gap-x-14 gap-y-12 lg:grid-cols-[1.7fr_1fr]">
      <div>
        {clubs.data.length === 0 ? (
          <div className="border-line border-y py-8">
            <h2 className="font-display font-bold text-[1.4rem] tracking-[-0.02em]">You’re not in a club yet</h2>
            <p className="mt-2 max-w-[52ch] text-muted-ink leading-relaxed">Open the invite link your club sent you, or start one and send yours. Two friends who hike together is enough.</p>
          </div>
        ) : (
          <ul className="border-line border-t">
            {clubs.data.map((c) => {
              const logo = pictureUrl("club-images", c.logo_path);
              return (
                <li className="border-line border-b" key={c.id}>
                  <Link className="group flex items-center gap-4 py-4" href={`/clubs/${c.slug}`}>
                    <span aria-hidden className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-forest font-display font-extrabold text-[1.5rem] text-paper">
                      {/* eslint-disable-next-line @next/next/no-img-element -- small, resized before upload */}
                      {logo ? <img alt="" className="size-full object-cover" src={logo} /> : Array.from(c.name)[0]?.toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-display font-bold text-[1.3rem] leading-tight tracking-[-0.02em] decoration-1 underline-offset-4 group-hover:underline">{c.name}</span>
                      <span className="mt-0.5 block text-[15px] text-muted-ink">
                        {c.status === "requested" ? "You’ve asked to join" : [c.region, plural(c.members ?? 0, "member")].filter(Boolean).join(", ")}
                      </span>
                    </span>
                    {c.waiting > 0 && <span className="shrink-0 rounded-md bg-climb px-2.5 py-1 font-semibold text-[14px] text-white">{c.waiting} waiting</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div>
        <h2 className="mb-4 font-display font-bold text-[1.3rem] tracking-[-0.02em]">Have an invite?</h2>
        <TypeCode />
      </div>
    </div>
  );
}
