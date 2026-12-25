import type { Metadata } from "next";

import { Gate } from "@/components/account/gate";
import { Page } from "@/components/account/shell";
import { Dashboard } from "@/components/account/dashboard";

export const metadata: Metadata = { title: "My hikes on Apex", robots: { index: false } };

export default function DashboardPage() {
  return (
    <Page title="My hikes">
      <Gate>
        <Dashboard />
      </Gate>
    </Page>
  );
}
