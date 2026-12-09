import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { AppleMark, Peak } from "@/components/landing/icons";
import { APP_STORE_ID, APP_STORE_URL } from "@/lib/appStore";

/** Group codes: six characters, no 0, O, 1 or I (the app's groupRules). */
const CODE = /^[A-HJ-NP-Z2-9]{6}$/;

type Props = { params: Promise<{ code: string }> };

async function codeOf({ params }: Props): Promise<string | null> {
  const { code } = await params;
  const upper = code.toUpperCase();
  return CODE.test(upper) ? upper : null;
}

/** apex://join-group?code=…: Apex opens Join with the code filled in and joins. */
function appLink(code: string): string {
  return `apex://join-group?code=${code}`;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const code = await codeOf(props);
  return {
    title: "Join a group on Apex",
    description: "You’re invited to a group on Apex. See who climbs the most each week.",
    // Private links: kept out of search.
    robots: { index: false, follow: false },
    openGraph: {
      title: "Join my group on Apex",
      description: "See who climbs the most each week. Get Apex and join with the code.",
      images: [{ url: "/og.png", width: 1200, height: 630, alt: "Apex: rank every trail you climb" }],
    },
    // Safari's Apex banner: "Open" joins straight away when Apex is installed.
    itunes: code ? { appId: APP_STORE_ID, appArgument: appLink(code) } : { appId: APP_STORE_ID },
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

function ButtonRow({ code }: { code: string | null }) {
  return (
    <>
      <div className="mt-8 rounded-3xl border border-line bg-white/60 px-5 py-5 text-center">
        <p className="text-[13px] text-muted-ink">Group code</p>
        <p
          aria-label={code ? `Code ${code.split("").join(" ")}` : undefined}
          className="mt-1 font-semibold text-[2.1rem] text-ink tabular-nums tracking-[0.18em] select-all"
        >
          {code ? `${code.slice(0, 3)} ${code.slice(3)}` : "··· ···"}
        </p>
      </div>
      <div className="mt-4 flex flex-col gap-3">
        <a
          aria-disabled={code == null}
          className="press flex h-14 items-center justify-center gap-2 rounded-full bg-ink px-6 font-semibold text-[17px] text-paper aria-disabled:opacity-60"
          href={code ? appLink(code) : undefined}
        >
          <Peak className="size-5" /> Join in Apex
        </a>
        <a
          className="press flex h-14 items-center justify-center gap-2 rounded-full border border-line bg-white/60 px-6 font-semibold text-[17px] text-ink"
          href={APP_STORE_URL}
        >
          <AppleMark className="size-5" /> Get Apex on the App Store
        </a>
      </div>
    </>
  );
}

/** The code and buttons are the only part that needs the URL, so the rest of the page is a static shell. */
async function Buttons(props: Props) {
  const code = await codeOf(props);
  if (!code) notFound();
  return <ButtonRow code={code} />;
}

async function TypeIt(props: Props) {
  const code = await codeOf(props);
  return <strong className="font-semibold text-ink">{code ?? "the code"}</strong>;
}

/**
 * A group invite: hikeapex.com/g/<code>. Apex installed: "Join in Apex" joins.
 * Not yet: the App Store, then back here (no universal links until the next
 * store build). The code is on the page too, in case the link gets lost.
 */
export default function GroupInvitePage({ params }: Props) {
  return (
    <div className="flex min-h-svh flex-col bg-paper text-ink">
      <header className="mx-auto flex w-full max-w-xl items-center px-5 py-5">
        <Link className="flex h-11 items-center gap-2 font-display font-extrabold text-[20px] tracking-[-0.03em]" href="/">
          <Peak className="size-6" /> Apex
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pt-6 pb-10" id="main">
        <p className="font-mono text-[11px] text-climb uppercase tracking-[0.16em]">Group invite</p>
        <h1 className="mt-3 font-display font-extrabold text-[clamp(2.4rem,11vw,3.6rem)] leading-[0.98] tracking-[-0.035em] [text-wrap:balance]">
          You’re invited to a group.
        </h1>
        <p className="mt-4 max-w-[36ch] text-[1.06rem] text-muted-ink leading-relaxed [text-wrap:pretty]">
          See who climbs the most each week. Apex records your hikes and puts them on the group’s board.
        </p>

        <Suspense fallback={<ButtonRow code={null} />}>
          <Buttons params={params} />
        </Suspense>

        <section aria-labelledby="new-here" className="mt-10 rounded-3xl bg-raised/60 px-5 py-6">
          <h2 className="font-display font-bold text-[1.25rem] tracking-[-0.02em]" id="new-here">
            New to Apex?
          </h2>
          <ol className="mt-4 space-y-4">
            <Step n={1}>Get Apex from the App Store and sign up.</Step>
            <Step n={2}>
              Come back to this page and tap <strong className="font-semibold text-ink">Join in Apex</strong>.
            </Step>
            <Step n={3}>
              Or in Apex, go to Social, tap <strong className="font-semibold text-ink">Join with code</strong> and type{" "}
              <Suspense fallback={<strong className="font-semibold text-ink">the code</strong>}>
                <TypeIt params={params} />
              </Suspense>
              .
            </Step>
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
