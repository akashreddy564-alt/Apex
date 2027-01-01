"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

import { Button, Field, Notice } from "@/components/account/ui";
import { buttonClass } from "@/lib/look";
import { countStep } from "@/lib/count";
import { useDo } from "@/lib/useDo";

const KEY = "apex-invite";
const SECRET = /^[A-Za-z0-9_-]{32}$/;
const EVENT = "apex-invite";

/** What came after the #, or null. A browser never sends that part to a server. */
export function inviteIn(text: string): string | null {
  const last = text.trim().split("#").pop() ?? "";
  return SECRET.test(last) ? last : null;
}
export function keepInvite(secret: string | null) {
  try {
    if (secret) sessionStorage.setItem(KEY, secret);
    else sessionStorage.removeItem(KEY);
  } catch {
    // Storage is off: the link has to be opened again after signing in.
  }
  window.dispatchEvent(new Event(EVENT));
}
const kept = () => {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
};

/**
 * Takes the invite out of the address as soon as the page opens, so it isn't
 * left in the history or copied along. This tab keeps it until it's used,
 * because signing in may leave the page and come back.
 */
export function HoldInvite() {
  useEffect(() => {
    const take = () => {
      if (!window.location.hash) return;
      const secret = inviteIn(window.location.hash);
      window.history.replaceState(null, "", window.location.pathname);
      if (secret) {
        keepInvite(secret);
        countStep("opened");
      }
    };
    take();
    window.addEventListener("hashchange", take);
    return () => window.removeEventListener("hashchange", take);
  }, []);
  return null;
}

type State = "asked" | "waiting" | "member" | "removed" | "expired" | "revoked" | "unknown";
const SAYS: Record<Exclude<State, "asked" | "waiting" | "member">, [string, string]> = {
  expired: ["This link has run out", "Ask whoever sent it for a new one."],
  revoked: ["This link was turned off", "Ask whoever sent it for a new one."],
  unknown: ["That link doesn’t work", "Part of it may be missing. Open it again from the message it came in, or ask for a new one."],
  removed: ["You can’t ask with this link", "If you think that’s a mistake, talk to someone at the club."],
};

export function Join() {
  const { run, busy, error } = useDo();
  const secret = useSyncExternalStore(
    (l) => {
      window.addEventListener(EVENT, l);
      return () => window.removeEventListener(EVENT, l);
    },
    kept,
    () => null,
  );
  const [got, setGot] = useState<{ state: State; ref?: string; slug?: string } | null>(null);
  const [typed, setTyped] = useState("");
  const [bad, setBad] = useState(false);

  async function ask() {
    const answer = await run<{ state: State; ref?: string; slug?: string }>("ask_to_join", { p_secret: secret });
    if (!answer.ok) return;
    setGot(answer.data);
    keepInvite(null);
    if (answer.data.state === "asked") countStep("asked");
  }

  if (got?.state === "member")
    return (
      <div role="status">
        <h2 className="font-display font-bold text-[1.6rem] tracking-[-0.025em]">You’re already in</h2>
        <Link className={buttonClass("main", "mt-5")} href={got.slug ? `/clubs/${got.slug}` : "/clubs"}>
          Open the club
        </Link>
      </div>
    );
  if (got?.state === "asked" || got?.state === "waiting")
    return (
      <div role="status">
        <h2 className="font-display font-bold text-[1.6rem] tracking-[-0.025em]">{got.state === "asked" ? "You’ve asked to join" : "You’ve asked already"}</h2>
        <p className="mt-2 max-w-[54ch] text-[16.5px] leading-relaxed">Someone at the club has to say yes. They may ask for this code, so they know it’s you:</p>
        <p className="mt-5 w-fit rounded-2xl bg-white px-7 py-4 font-display font-extrabold text-[2.4rem] leading-none tracking-[0.06em] ring-1 ring-line">{got.ref}</p>
        <p className="mt-5 max-w-[54ch] text-[15.5px] text-muted-ink leading-relaxed">Apex doesn’t email you about it. Come back to your clubs page to see if you’re in. The code is there too.</p>
        <Link className={buttonClass("main", "mt-5")} href="/clubs">
          Your clubs
        </Link>
      </div>
    );
  return (
    <div className="space-y-6">
      {got && (
        <Notice tone="bad">
          <strong className="block font-semibold">{SAYS[got.state as keyof typeof SAYS][0]}</strong>
          {SAYS[got.state as keyof typeof SAYS][1]}
        </Notice>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
      {secret && !got ? (
        <div>
          <p className="max-w-[56ch] text-[16.5px] leading-relaxed">If you ask, the club’s owner and admins see your name and username. They don’t see your hikes, your rankings or your email. Other members won’t know you’re there.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button busy={!!busy} className="min-h-12 px-7 text-[16px]" onClick={() => void ask()}>
              {busy ? "Asking…" : "Ask to join"}
            </Button>
            <Button look="plain" onClick={() => keepInvite(null)}>
              Not now
            </Button>
          </div>
        </div>
      ) : (
        <PasteLink
          bad={bad}
          onChange={(t) => {
            setTyped(t);
            setBad(false);
          }}
          onOpen={() => {
            const s = inviteIn(typed);
            setBad(!s);
            if (!s) return;
            setGot(null);
            setTyped("");
            keepInvite(s);
          }}
          value={typed}
        />
      )}
    </div>
  );
}

export function PasteLink({ value, bad, onChange, onOpen }: { value: string; bad: boolean; onChange: (t: string) => void; onOpen: () => void }) {
  return (
    <form
      className="max-w-lg"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onOpen();
      }}
    >
      <Field autoCapitalize="none" autoComplete="off" error={bad ? "That isn’t a whole invite link. Copy all of it, to the very end." : null} id="invite-link" label="Invite link" onChange={(e) => onChange(e.target.value)} placeholder="https://hikeapex.com/clubs/join#…" spellCheck={false} value={value} />
      <Button className="mt-4" disabled={!value.trim()} look="plain" type="submit">
        Use this link
      </Button>
    </form>
  );
}
