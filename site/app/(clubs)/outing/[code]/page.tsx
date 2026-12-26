import type { Metadata } from "next";
import { Suspense } from "react";

import { Bones } from "@/components/account/ui";
import { ConfirmPage } from "@/components/club/outing";
import { publicOuting } from "@/lib/clubFacts";

type Props = { params: Promise<{ code: string }> };

const clean = (code: string) => (/^[A-HJ-NP-Z2-9]{10}$/i.test(code) ? code.toUpperCase() : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = clean((await params).code);
  const hike = code ? await publicOuting(code) : null;
  const title = hike ? `Were you on ${hike.title}?` : "A club hike on Apex";
  const description = hike ? `Say you were there with ${hike.club.name}. No app or recording needed.` : "Say you were there. No app or recording needed.";
  // Whoever has the link may see the hike; search engines may not.
  return { title, description, robots: { index: false, follow: false }, openGraph: { title, description, images: [{ url: "/og-home.png", width: 1200, height: 630, alt: "Apex" }] } };
}

async function Hike({ params }: Props) {
  return <ConfirmPage code={clean((await params).code)} />;
}

export default function OutingPage({ params }: Props) {
  return (
    <div className="mx-auto w-full max-w-2xl px-5 pt-10 sm:px-8 sm:pt-14">
      <Suspense fallback={<Bones />}>
        <Hike params={params} />
      </Suspense>
    </div>
  );
}
