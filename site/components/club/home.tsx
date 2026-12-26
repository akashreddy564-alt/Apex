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
import { cn } from "@/lib/utils";

import { CARD } from "./parts/bits";
import { MiniPoster } from "./parts/poster";
import { Welcome } from "./welcome";

export function ClubsHome() {
  const { state } = useAccount();
  if (state === "out") return <Welcome code={<TypeCode />} />;
  return (
    <Page action={state === "in" && <Link className={buttonClass()} href="/clubs/create">Start a club</Link>} title="Your clubs">
      <Gate>
        <Mine />
      </Gate>
    </Page>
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
    <div className="grid gap-x-12 gap-y-12 lg:grid-cols-[1.9fr_1fr]">
      <div>
        {clubs.data.length === 0 ? (
          <div className={cn(CARD, "overflow-hidden")}>
            <MiniPoster className="h-40" seed="none yet" />
            <div className="p-6 sm:p-8">
              <h2 className="font-display font-bold text-[1.6rem] leading-tight tracking-[-0.02em]">You’re not in a club yet</h2>
              <p className="mt-2 max-w-[52ch] text-muted-ink leading-relaxed">Open the invite link your club sent you, or start one and send yours. Two friends who hike together is enough.</p>
            </div>
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {clubs.data.map((c) => {
              const logo = pictureUrl("club-images", c.logo_path);
              return (
                <li key={c.id}>
                  <Link className={cn(CARD, "press group block h-full overflow-hidden")} href={`/clubs/${c.slug}`}>
                    <div className="relative">
                      <MiniPoster className="h-36" cover={pictureUrl("club-images", c.cover_path)} seed={c.slug} />
                      {/* eslint-disable-next-line @next/next/no-img-element -- small, resized before upload */}
                      {logo && <img alt="" className="absolute -bottom-6 left-5 size-14 rounded-xl object-cover ring-4 ring-white" src={logo} />}
                      {c.waiting > 0 && <span className="absolute top-3 right-3 rounded-full bg-climb px-3 py-1 font-semibold text-[14px] text-white">{c.waiting} waiting</span>}
                    </div>
                    <span className={cn("block p-5", logo && "pt-9")}>
                      <span className="block break-words font-display font-bold text-[1.45rem] leading-tight tracking-[-0.025em] decoration-2 underline-offset-4 group-hover:underline">{c.name}</span>
                      <span className="mt-1 block text-[15px] text-muted-ink">
                        {c.status === "requested" ? "You’ve asked to join" : [c.region, plural(c.members ?? 0, "member")].filter(Boolean).join(", ")}
                      </span>
                    </span>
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
