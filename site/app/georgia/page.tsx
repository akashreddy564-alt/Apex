import type { Metadata } from "next";
import Link from "next/link";

import { Peak } from "@/components/landing/icons";
import { GeorgiaRanker } from "@/components/georgia/GeorgiaRanker";

const TITLE = "What’s the best hike in Georgia?";
const DESCRIPTION = "Tap the hikes you’ve done, settle a few match-ups, and get your ranked list. No account needed.";
const IMAGE = { url: "/og-georgia.png", width: 1200, height: 630, alt: "Blood Mountain or Raven Cliff Falls? Rank Georgia’s best hikes on Apex." };

export const metadata: Metadata = {
  title: `${TITLE} | Apex`,
  description: DESCRIPTION,
  alternates: { canonical: "/georgia" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/georgia", siteName: "Apex", type: "website", images: [IMAGE] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [IMAGE] },
};

export default function GeorgiaPage() {
  return (
    <div className="flex min-h-svh flex-col bg-paper text-ink">
      <header className="mx-auto flex w-full max-w-xl items-center px-5 pt-4">
        <Link className="flex h-11 items-center gap-2 font-display font-extrabold text-[20px] tracking-[-0.03em]" href="/">
          <Peak className="size-6" /> Apex
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pt-3 pb-10" id="main">
        <GeorgiaRanker />
      </main>
    </div>
  );
}
