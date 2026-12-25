import type { Metadata } from "next";

import { Gate } from "@/components/account/gate";
import { Page } from "@/components/account/shell";
import { Settings } from "@/components/account/settings";

export const metadata: Metadata = { title: "Settings on Apex", robots: { index: false } };

export default function SettingsPage() {
  return (
    <Page narrow title="Settings">
      <Gate>
        <Settings />
      </Gate>
    </Page>
  );
}
