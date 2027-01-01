"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Button } from "./ui";

export function Retry({ children = "Try again" }: { children?: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <Button busy={busy} look="plain" onClick={() => start(() => router.refresh())}>
      {busy ? "Trying…" : children}
    </Button>
  );
}
