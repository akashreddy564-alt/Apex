import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { Peak } from "@/components/landing/icons";
import { who } from "@/lib/server/apex";

import { Calm, Fresh, Nav, SignInLink } from "./nav";
import { Face } from "./ui";

async function Who() {
  const me = await who();
  if (me.state === "in")
    return (
      <>
        <Fresh me={me.profile.id} />
        <Link className="press flex size-11 items-center justify-center rounded-full" href="/settings">
          <Face name={me.profile.display_name} path={me.profile.avatar_path} />
          <span className="sr-only">Settings</span>
        </Link>
      </>
    );
  return (
    <>
      <Fresh me={null} />
      {me.state === "out" && <SignInLink />}
    </>
  );
}

/** The bar is the same for everyone and ready at once; who's signed in arrives after it. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <Calm>
      <div className="flex min-h-svh flex-col bg-paper text-ink">
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="border-line border-b">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-5 sm:px-8">
            <Link className="flex h-16 items-center gap-2 font-display font-extrabold text-[21px] tracking-[-0.03em]" href="/">
              <Peak className="size-6" /> Apex
            </Link>
            <Suspense fallback={<span className="order-last h-12 basis-full sm:order-none sm:h-16 sm:basis-auto" />}>
              <Nav />
            </Suspense>
            <div className="ml-auto flex h-16 items-center">
              <Suspense fallback={<span className="size-11" />}>
                <Who />
              </Suspense>
            </div>
          </div>
        </header>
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
    </Calm>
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
