import type { Metadata } from "next";
import { Suspense } from "react";

import { Bones } from "@/components/account/ui";
import { Invited } from "@/components/club/invited";
import { publicInvite } from "@/lib/clubFacts";

type Props = { params: Promise<{ code: string }> };

const clean = (code: string) => (/^[A-HJ-NP-Z2-9]{10}$/i.test(code) ? code.toUpperCase() : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = clean((await params).code);
  const club = code ? await publicInvite(code) : null;
  const title = club ? `Join ${club.name} on Apex` : "A club invite on Apex";
  const description = "Keep tracking your hikes however you like. See what the club climbs together.";
  // Whoever has the link may see the name; search engines may not.
  return { title, description, robots: { index: false, follow: false }, openGraph: { title, description, images: [{ url: "/og-home.png", width: 1200, height: 630, alt: "Apex" }] } };
}

async function Invite({ params }: Props) {
  return <Invited code={clean((await params).code)} />;
}

export default function JoinPage({ params }: Props) {
  return (
    <div className="mx-auto w-full max-w-2xl px-5 pt-10 sm:px-8 sm:pt-14">
      <Suspense fallback={<Bones />}>
        <Invite params={params} />
      </Suspense>
    </div>
  );
}
