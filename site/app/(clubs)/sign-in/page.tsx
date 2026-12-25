import type { Metadata } from "next";
import { Suspense } from "react";

import { Bones } from "@/components/account/ui";
import { SignedIn } from "@/components/account/signed-in";

export const metadata: Metadata = { title: "Sign in to Apex", robots: { index: false } };

export default function SignInPage() {
  return (
    <div className="mx-auto w-full max-w-2xl px-5 pt-12 sm:px-8 sm:pt-20">
      <h1 className="sr-only">Sign in to Apex</h1>
      <Suspense fallback={<Bones />}>
        <SignedIn />
      </Suspense>
    </div>
  );
}
