"use client";

import Link from "next/link";
import { MotionConfig } from "motion/react";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { Peak } from "@/components/landing/icons";
import { SessionProvider, useAccount } from "@/lib/session";

import { buttonClass, Face } from "./ui";

const LINKS = [
  { href: "/clubs", label: "Clubs" },
  { href: "/dashboard", label: "My hikes" },
  { href: "/import", label: "Import" },
];

function Who({ path }: { path: string }) {
  const { state, profile } = useAccount();
  if (state === "in" && profile)
    return (
      <Link aria-label="Settings" className="press flex size-11 items-center justify-center rounded-full" href="/settings">
        <Face name={profile.display_name} path={profile.avatar_path} />
      </Link>
    );
  if (state === "out" && path && path !== "/sign-in" && !path.startsWith("/join/"))
    return (
      <Link className={buttonClass("plain")} href={`/sign-in?next=${encodeURIComponent(path)}`}>
        Sign in
      </Link>
    );
  return <span className="size-11" />;
}

function Bar({ path }: { path: string }) {
  return (
    <header className="border-line border-b">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-5 sm:px-8">
        <Link className="flex h-16 items-center gap-2 font-display font-extrabold text-[21px] tracking-[-0.03em]" href="/">
          <Peak className="size-6" /> Apex
        </Link>
        <nav aria-label="Main" className="order-last -mx-3 flex basis-full sm:order-none sm:mx-0 sm:basis-auto">
          {LINKS.map((l) => (
            <Link
              aria-current={path === l.href || path.startsWith(`${l.href}/`) ? "page" : undefined}
              className="-mb-px flex h-12 items-center border-transparent border-b-2 px-3 font-medium text-[15px] text-muted-ink hover:text-ink aria-[current]:border-climb aria-[current]:text-ink sm:h-16"
              href={l.href}
              key={l.href}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto">
          <Who path={path} />
        </div>
      </div>
    </header>
  );
}

/** The address is only known per visit; the bar itself is ready before that. */
function HereBar() {
  return <Bar path={usePathname()} />;
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <MotionConfig reducedMotion="user">
      <div className="flex min-h-svh flex-col bg-paper text-ink">
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <Suspense fallback={<Bar path="" />}>
          <HereBar />
        </Suspense>
        <main className="w-full flex-1" id="main">
          {children}
        </main>
        <footer className="mx-auto w-full max-w-6xl px-5 pt-16 pb-8 text-[14px] text-muted-ink sm:px-8">
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 border-line border-t pt-5">
            <Link className="link-draw" href="/privacy">Privacy</Link>
            <Link className="link-draw" href="/terms">Terms</Link>
            <Link className="link-draw" href="/support">Support</Link>
          </nav>
        </footer>
      </div>
      </MotionConfig>
    </SessionProvider>
  );
}

export function Page({ title, intro, children, narrow = false, action }: { title: string; intro?: ReactNode; children: ReactNode; narrow?: boolean; action?: ReactNode }) {
  return (
    <div className={`mx-auto w-full px-5 pt-10 sm:px-8 sm:pt-14 ${narrow ? "max-w-2xl" : "max-w-6xl"}`}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <h1 className="font-display font-extrabold text-[clamp(2.1rem,6vw,3.25rem)] leading-[1] tracking-[-0.035em]">{title}</h1>
        {action}
      </div>
      {intro && <div className="mt-4 max-w-[60ch] text-[1.06rem] text-muted-ink leading-relaxed [text-wrap:pretty]">{intro}</div>}
      <div className="mt-9">{children}</div>
    </div>
  );
}
