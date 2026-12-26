"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { Bones, Button, buttonClass, Notice } from "@/components/account/ui";
import type { InvitedTo } from "@/lib/clubs";
import { countStep } from "@/lib/count";
import { pictureUrl, rpc } from "@/lib/supabase";
import { plural } from "@/lib/units";
import { useLoad } from "@/lib/useLoad";

import { Join } from "./join";
import { Tear, Ticket } from "./parts/ticket";

export function Invited({ code }: { code: string | null }) {
  const router = useRouter();
  const invite = useLoad(code, () => rpc<InvitedTo | null>("club_invite", { p_code: code }));
  const works = !!invite.data;
  useEffect(() => {
    if (works) countStep("opened");
  }, [works]);
  if (invite.loading) return <Bones />;
  if (invite.error && !invite.data)
    return (
      <Notice action={<Button look="plain" onClick={invite.reload}>Try again</Button>} tone="bad">
        {invite.error}
      </Notice>
    );
  const club = invite.data;
  if (!club)
    return (
      <>
        <h1 className="font-display font-extrabold text-[clamp(2.2rem,8vw,3.4rem)] leading-[0.98] tracking-[-0.035em]">This invite link doesn’t work</h1>
        <p className="mt-4 max-w-[46ch] text-[1.06rem] text-muted-ink leading-relaxed">It may have expired or been turned off, or a letter is missing. Ask your club for a new one.</p>
        <Link className={buttonClass("plain", "mt-6")} href="/clubs">
          Go to clubs
        </Link>
      </>
    );
  const logo = pictureUrl("club-images", club.logo_path);
  return (
    <Ticket seed={club.slug}>
      {/* eslint-disable-next-line @next/next/no-img-element -- small, resized before upload */}
      {logo && <img alt="" className="relative -mt-16 mb-5 size-20 rounded-2xl object-cover ring-4 ring-white sm:-mt-20" src={logo} />}
      <h1 className="break-words font-display font-extrabold text-[clamp(2.2rem,7.6vw,3.4rem)] leading-[0.97] tracking-[-0.035em]">You’re invited to {club.name}</h1>
      <p className="mt-4 text-[1.06rem] text-muted-ink leading-relaxed">
        {club.region ? `${club.region}, ` : ""}
        {plural(club.members, "member")}. Keep tracking your hikes in whatever app you like. This is where the club adds them up.
      </p>
      {club.description && <p className="mt-4 max-w-[60ch] whitespace-pre-line break-words leading-relaxed">{club.description}</p>}
      <Tear />
      <Join code={code!} name={club.name} onJoined={() => router.push(`/clubs/${club.slug}`)} slug={club.slug} />
    </Ticket>
  );
}
