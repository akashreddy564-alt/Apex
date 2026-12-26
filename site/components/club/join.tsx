"use client";

import { useState } from "react";

import { Gate } from "@/components/account/gate";
import { Button, Field, inputClass, Notice } from "@/components/account/ui";
import { JOINED, joinClub, type Joined, type ShareChoice } from "@/lib/clubs";
import { countStep } from "@/lib/count";
import { plain } from "@/lib/supabase";

import { ShareForm } from "./share-form";

interface Props {
  slug: string;
  name: string;
  code?: string;
  /** Someone has to say yes first. */
  asks?: boolean;
  /** Instead of "Join …", when joining does something more. */
  action?: string;
  why?: string;
  onJoined: () => void | Promise<void>;
}

export function Join(props: Props) {
  return (
    <Gate why={props.why ?? `Sign in to ${props.asks ? "ask to join" : "join"} ${props.name}`}>
      <Choose {...props} />
    </Gate>
  );
}

function Choose({ slug, name, code, asks = false, action, onJoined }: Props) {
  const [share, setShare] = useState<ShareChoice | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<Joined | null>(null);

  async function go() {
    if (!share) return setError("Choose what to share first.");
    setBusy(true);
    setError(null);
    try {
      const got = await joinClub(slug, code ?? null, share, note);
      if (got === "joined") {
        countStep("joined");
        return onJoined();
      }
      if (got === "requested") countStep("asked");
      setAnswer(got);
    } catch (e) {
      setError(plain(e));
    }
    setBusy(false);
  }

  if (answer && answer !== "joined") return <Notice tone={answer === "requested" ? "good" : "bad"}>{JOINED[answer]}</Notice>;
  return (
    <div className="max-w-xl space-y-6">
      <ShareForm club={name} onChange={setShare} value={share} />
      {asks && (
        <Field hint="The club’s leaders see this with your name." id="note" label="Say hello (optional)">
          <textarea className={inputClass} id="note" maxLength={200} onChange={(e) => setNote(e.target.value)} rows={2} value={note} />
        </Field>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
      <Button busy={busy} onClick={go}>
        {busy ? "One moment…" : asks ? "Ask to join" : action ?? `Join ${name}`}
      </Button>
    </div>
  );
}
