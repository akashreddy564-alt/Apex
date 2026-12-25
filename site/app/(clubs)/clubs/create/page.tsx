import type { Metadata } from "next";

import { Gate } from "@/components/account/gate";
import { Page } from "@/components/account/shell";
import { CreateClub } from "@/components/club/create";

export const metadata: Metadata = { title: "Start a club on Apex", robots: { index: false } };

export default function CreateClubPage() {
  return (
    <Page intro="It takes a minute. The page starts private, so you can set it up before anyone sees it." narrow title="Start a club">
      <Gate>
        <CreateClub />
      </Gate>
    </Page>
  );
}
