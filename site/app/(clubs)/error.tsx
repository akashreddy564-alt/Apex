"use client";

import { Button, Notice } from "@/components/account/ui";

/** A page that couldn't be read. It never shows what was there before. */
export default function Failed({ retry }: { retry: () => void }) {
  return (
    <div className="mx-auto max-w-2xl px-5 pt-14 sm:px-8">
      <h1 className="mb-6 font-display font-extrabold text-[clamp(1.9rem,6vw,2.8rem)] leading-[1.02] tracking-[-0.035em]">This page didn’t load</h1>
      <Notice
        action={
          <Button look="plain" onClick={retry}>
            Try again
          </Button>
        }
        tone="bad"
      >
        Apex couldn’t be reached, or something went wrong on our side. Check your connection and try again. Nothing was changed.
      </Notice>
    </div>
  );
}
