import type { Metadata } from "next";
import { Suspense } from "react";

import { Gate } from "@/components/account/gate";
import { Page } from "@/components/account/shell";
import { Bones } from "@/components/account/ui";
import { AddHike } from "@/components/club/add-hike";

export const metadata: Metadata = { title: "Add a club hike on Apex", robots: { index: false } };

type Props = { params: Promise<{ slug: string }> };

async function Club({ params }: Props) {
  return <AddHike slug={(await params).slug.toLowerCase()} />;
}

export default function AddHikePage({ params }: Props) {
  return (
    <Page intro="For a hike the club has already done. You add it once, and everyone who came confirms from a link." narrow title="Add a club hike">
      <Gate>
        <Suspense fallback={<Bones />}>
          <Club params={params} />
        </Suspense>
      </Gate>
    </Page>
  );
}
