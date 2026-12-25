"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

import { safeNext } from "@/lib/account";

import { Gate } from "./gate";
import { Bones } from "./ui";

function Onward({ to }: { to: string }) {
  const router = useRouter();
  useEffect(() => router.replace(to), [router, to]);
  return <Bones rows={2} />;
}

export function SignedIn() {
  const next = safeNext(useSearchParams().get("next"));
  return (
    <Gate>
      <Onward to={next} />
    </Gate>
  );
}
