import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { Bones } from "./ui";

/** Holds the page's place while the server finds out who's asking. */
export function Later({ children, rows = 5 }: { children: ReactNode; rows?: number }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-5 pt-14 sm:px-8">
          <Bones rows={rows} />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

/** Titles and cards never say which club, route or person a page is about. */
export const quiet = (title: string): Metadata => ({ title, description: "Apex, for hiking clubs.", robots: { index: false, follow: false }, openGraph: { title, description: "Apex, for hiking clubs." }, twitter: { title, description: "Apex, for hiking clubs." } });
