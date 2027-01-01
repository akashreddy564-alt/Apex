"use client";

import { leaving } from "@/lib/leaving";
import { buttonClass } from "@/lib/look";
import { MotionConfig } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";


const LINKS = [
  { href: "/clubs", label: "Clubs" },
  { href: "/dashboard", label: "My hikes" },
  { href: "/rankings", label: "Rankings" },
];

export function Calm({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="order-last -mx-3 flex basis-full overflow-x-auto [scrollbar-width:none] sm:order-none sm:mx-0 sm:basis-auto">
      {LINKS.map((l) => (
        <Link
          aria-current={path === l.href || path.startsWith(`${l.href}/`) || (path === "/import" && l.href === "/dashboard") ? "page" : undefined}
          className="flex h-12 shrink-0 items-center whitespace-nowrap border-transparent border-b-2 px-3 font-medium text-[15px] text-muted-ink hover:text-ink aria-[current]:border-climb aria-[current]:text-ink sm:h-16"
          href={l.href}
          key={l.href}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

export function SignInLink() {
  const path = usePathname();
  // These already show the sign-in form.
  if (path === "/sign-in" || path === "/clubs/join") return null;
  return (
    <Link className={buttonClass("plain")} href={`/sign-in?next=${encodeURIComponent(path)}`}>
      Sign in
    </Link>
  );
}

const AWAY_MS = 30_000;

/**
 * Asks the server again when someone comes back to the page: they may have been
 * removed from a club, or someone else may have signed in. A page the browser
 * kept from before is thrown away, never shown as it was.
 */
export function Fresh({ me }: { me: string | null }) {
  const router = useRouter();
  const was = useRef(me);
  useEffect(() => {
    if (was.current && was.current !== me && !leaving.now()) window.location.reload();
    was.current = me;
  }, [me]);
  useEffect(() => {
    let left = 0;
    const seen = () => {
      if (document.visibilityState === "hidden") left = Date.now();
      else if (left && Date.now() - left > AWAY_MS) router.refresh();
    };
    const kept = (e: PageTransitionEvent) => e.persisted && window.location.reload();
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("pageshow", kept);
    return () => {
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("pageshow", kept);
    };
  }, [router]);
  return null;
}
