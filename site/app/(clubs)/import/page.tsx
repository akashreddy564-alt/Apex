import type { Metadata } from "next";

import { Gate } from "@/components/account/gate";
import { Page } from "@/components/account/shell";
import { ImportFlow } from "@/components/import/flow";

export const metadata: Metadata = { title: "Import your hikes on Apex", robots: { index: false } };

export default function ImportPage() {
  return (
    <Page title="Import your hikes">
      <Gate>
        <ImportFlow />
      </Gate>
    </Page>
  );
}
