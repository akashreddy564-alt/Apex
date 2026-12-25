import type { Metadata } from "next";
import { Suspense } from "react";

import { Gate } from "@/components/account/gate";
import { Page } from "@/components/account/shell";
import { Bones } from "@/components/account/ui";
import { Manage } from "@/components/club/manage";

export const metadata: Metadata = { title: "Manage your club on Apex", robots: { index: false } };

type Props = { params: Promise<{ slug: string }> };

async function Club({ params }: Props) {
  return <Manage slug={(await params).slug.toLowerCase()} />;
}

export default function ManagePage({ params }: Props) {
  return (
    <Page narrow title="Manage your club">
      <Gate>
        <Suspense fallback={<Bones />}>
          <Club params={params} />
        </Suspense>
      </Gate>
    </Page>
  );
}
