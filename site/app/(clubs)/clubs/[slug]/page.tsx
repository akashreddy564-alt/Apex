import type { Metadata } from "next";
import { Suspense } from "react";

import { Bones } from "@/components/account/ui";
import { ClubView } from "@/components/club/view";
import { publicClub } from "@/lib/clubFacts";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = /^[a-z0-9-]{2,40}$/.test(slug) ? await publicClub(slug) : null;
  // A private club's page says nothing about itself, not even to a link preview.
  if (!page || page.club.visibility !== "public") return { title: "A club on Apex", robots: { index: false, follow: false } };
  const description = page.club.description?.slice(0, 200) || `${page.club.name} on Apex.`;
  return { title: `${page.club.name} on Apex`, description, alternates: { canonical: `/clubs/${slug}` }, openGraph: { title: page.club.name, description } };
}

async function Club({ params }: Props) {
  return <ClubView slug={(await params).slug.toLowerCase()} />;
}

export default function ClubPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-5 pt-14 sm:px-8"><Bones rows={5} /></div>}>
      <Club params={params} />
    </Suspense>
  );
}
