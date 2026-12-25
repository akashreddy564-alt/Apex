import type { Metadata } from "next";

import { ClubsHome } from "@/components/club/home";

export const metadata: Metadata = {
  title: "Hiking clubs on Apex",
  description: "One page for everything your hiking club climbs, whichever app each person tracks with.",
  alternates: { canonical: "/clubs" },
};

export default function ClubsPage() {
  return <ClubsHome />;
}
