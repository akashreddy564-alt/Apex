"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function ClubTabs({ slug, admin, waiting }: { slug: string; admin: boolean; waiting: number }) {
  const path = usePathname();
  const at = `/clubs/${slug}`;
  const tabs = [
    { href: at, label: "Home", on: path === at },
    { href: `${at}/find`, label: "Find a hike", on: /\/(find|routes|compare|shortlists)(\/|$)/.test(path) },
    { href: `${at}/outings`, label: "Outings", on: path.startsWith(`${at}/outings`) },
    ...(admin ? [{ href: `${at}/people`, label: "People", on: path.startsWith(`${at}/people`) }] : []),
  ];
  return (
    <nav aria-label="Club" className="-mx-2.5 flex max-w-[calc(100vw-1.25rem)] overflow-x-auto [scrollbar-width:none]">
      {tabs.map((t) => (
        <Link
          aria-current={t.on ? "page" : undefined}
          className="flex min-h-12 shrink-0 items-center gap-1.5 whitespace-nowrap border-transparent border-b-2 px-2.5 font-medium text-[15px] text-muted-ink hover:text-ink aria-[current]:border-forest aria-[current]:text-ink"
          href={t.href}
          key={t.href}
        >
          {t.label}
          {t.label === "People" && waiting > 0 && (
            <span className="rounded-full bg-climb px-2 py-0.5 font-semibold text-[12.5px] text-white tabular-nums">
              {waiting}
              <span className="sr-only"> waiting</span>
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
