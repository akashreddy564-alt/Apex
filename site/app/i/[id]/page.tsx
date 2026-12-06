import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { AppleMark, Peak } from "@/components/landing/icons";
import { APP_STORE_ID, APP_STORE_URL } from "@/lib/appStore";

/** Invite ids are profile ids. Anything else isn't an invite. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The inviter's secret (migration 039): with it, Apex makes you friends straight away. */
const TOKEN = /^[0-9a-f]{24}$/;

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string | string[] }> };

/** apex://friend/<id>, with the token when the link carried a well-formed one. */
async function appLink({ params, searchParams }: Props): Promise<string | null> {
  const [{ id }, { t }] = await Promise.all([params, searchParams]);
  if (!UUID.test(id)) return null;
  const token = typeof t === "string" && TOKEN.test(t) ? t : null;
  return `apex://friend/${id.toLowerCase()}${token ? `?t=${token}` : ""}`;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const open = await appLink(props);
  return {
    title: "You’re invited to Apex",
    description: "A friend wants to hike with you on Apex. Record your hikes, fly back over them in 3D and rank every trail.",
    // Personal links: kept out of search.
    robots: { index: false, follow: false },
    openGraph: {
      title: "You’re invited to Apex",
      description: "A friend wants to hike with you. Get Apex and add them.",
      images: [{ url: "/screens/light-07-trail-page.png", width: 780, height: 1688, alt: "The Apex trail page" }],
    },
    // Safari's Apex banner: "Open" goes straight to the friend when Apex is installed.
    itunes: open ? { appId: APP_STORE_ID, appArgument: open } : { appId: APP_STORE_ID },
  };
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span
        aria-hidden
        className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-raised font-semibold text-[13px] text-ink tabular-nums"
      >
        {n}
      </span>
      <span className="text-[1rem] text-ink/85 leading-relaxed [text-wrap:pretty]">{children}</span>
    </li>
  );
}

/** The two buttons are the only part that needs the id, so the rest of the page is a static shell. */
async function Buttons(props: Props) {
  const open = await appLink(props);
  if (!open) notFound();
  return <ButtonRow open={open} />;
}

function ButtonRow({ open }: { open: string | null }) {
  return (
    <div className="mt-8 flex flex-col gap-3">
      <a
        aria-disabled={open == null}
        className="press flex h-14 items-center justify-center gap-2 rounded-full bg-ink px-6 font-semibold text-[17px] text-paper aria-disabled:opacity-60"
        href={open ?? undefined}
      >
        <Peak className="size-5" /> Open in Apex
      </a>
      <a
        className="press flex h-14 items-center justify-center gap-2 rounded-full border border-line bg-white/60 px-6 font-semibold text-[17px] text-ink"
        href={APP_STORE_URL}
      >
        <AppleMark className="size-5" /> Get Apex on the App Store
      </a>
    </div>
  );
}

/**
 * An invite link: hikeapex.com/i/<inviter id>. Apex installed: "Open in Apex"
 * opens their page. Not yet: the App Store, then back here, so Apex knows
 * who sent you (no universal links until the next store build).
 */
export default function InvitePage({ params, searchParams }: Props) {
  return (
    <div className="flex min-h-svh flex-col bg-paper text-ink">
      <header className="mx-auto flex w-full max-w-xl items-center px-5 py-5">
        <Link className="flex h-11 items-center gap-2 font-display font-extrabold text-[20px] tracking-[-0.03em]" href="/">
          <Peak className="size-6" /> Apex
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pt-6 pb-10" id="main">
        <p className="font-mono text-[11px] text-climb uppercase tracking-[0.16em]">Invite</p>
        <h1 className="mt-3 font-display font-extrabold text-[clamp(2.4rem,11vw,3.6rem)] leading-[0.98] tracking-[-0.035em] [text-wrap:balance]">
          A friend wants to hike with you.
        </h1>
        <p className="mt-4 max-w-[36ch] text-[1.06rem] text-muted-ink leading-relaxed [text-wrap:pretty]">
          Apex records your hike, flies you back over it in 3D, and ranks it against every trail you’ve done.
        </p>

        <Suspense fallback={<ButtonRow open={null} />}>
          <Buttons params={params} searchParams={searchParams} />
        </Suspense>
        <section aria-labelledby="new-here" className="mt-10 rounded-3xl bg-raised/60 px-5 py-6">
          <h2 className="font-display font-bold text-[1.25rem] tracking-[-0.02em]" id="new-here">
            New to Apex?
          </h2>
          <ol className="mt-4 space-y-4">
            <Step n={1}>Get Apex from the App Store.</Step>
            <Step n={2}>
              Come back to this page and tap <strong className="font-semibold text-ink">Open in Apex</strong>, so Apex knows who
              sent you.
            </Step>
            <Step n={3}>Sign up. You’ll be friends straight away, and your first recorded hike helps them unlock new flyovers.</Step>
          </ol>
        </section>

        <p className="mt-auto pt-10 text-[13px] text-faint">
          Apex is for iPhone.{" "}
          <Link className="link-draw" href="/privacy">
            Privacy
          </Link>{" "}
          ·{" "}
          <Link className="link-draw" href="/support">
            Support
          </Link>
        </p>
      </main>
    </div>
  );
}
