"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { displayNameProblem, normalizeUsername, oldEnough, suggestUsername, TERMS_VERSION, usernameProblem } from "@/lib/account";
import { countStep } from "@/lib/count";
import { PROFILE_COLUMNS, useAccount, type Profile } from "@/lib/session";
import { plain, supabase } from "@/lib/supabase";

import { Bones, Button, Check, Field, Notice } from "./ui";

/**
 * Shows its children to someone signed in. Everyone else signs in or finishes
 * their account right here, so an invite is still on the screen afterwards.
 */
export function Gate({ children, why }: { children: ReactNode; why?: string }) {
  const { state, profile, retry } = useAccount();
  if (state === "loading") return <Bones />;
  if (state === "broken")
    return (
      <Notice action={<Button look="plain" onClick={retry}>Try again</Button>} tone="bad">
        Apex can’t load your account right now.
      </Notice>
    );
  if (state === "out") return <SignIn why={why} />;
  if (state === "setup") return profile?.terms_accepted_at ? <NewTerms /> : <FinishAccount />;
  return children;
}

function GoogleMark() {
  return (
    <svg aria-hidden className="size-[18px]" viewBox="0 0 48 48">
      <path d="M45.1 24.5c0-1.6-.1-2.7-.4-3.9H24v7.1h12.1c-.2 1.8-1.6 4.5-4.5 6.3l6.9 5.3c4.1-3.8 6.6-9.4 6.6-14.8z" fill="#4285F4" />
      <path d="M24 46c5.9 0 10.9-2 14.5-5.3L31.6 35c-1.9 1.3-4.4 2.2-7.6 2.2a13.200 13.200 0 0 1-12.500-9.100l-7.100 5.500A22 22 0 0 0 24 46z" fill="#34A853" />
      <path d="M11.500 28.100a13.500 13.500 0 0 1 0-8.400l-7.200-5.500a22 22 0 0 0 0 19.500z" fill="#FBBC05" />
      <path d="M24 10.700c4.100 0 6.900 1.800 8.500 3.300l6.200-6A21.300 21.300 0 0 0 24 2 22 22 0 0 0 4.300 14.200l7.200 5.500A13.300 13.300 0 0 1 24 10.700z" fill="#EA4335" />
    </svg>
  );
}

const APPLE = process.env.NEXT_PUBLIC_APPLE_SIGN_IN === "1";

export function SignIn({ why }: { why?: string }) {
  const { notice } = useAccount();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState(0);

  // Come back to this very page, so an invite isn't lost.
  const here = () => window.location.origin + window.location.pathname + window.location.search;

  async function send(to: string) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to)) return setError("That doesn’t look like an email address.");
    const wait = Math.ceil((60_000 - (Date.now() - sentAt)) / 1000);
    if (wait > 0) return setError(`You can ask for another code in ${wait} seconds.`);
    setBusy(true);
    setError(null);
    countStep("sign_in_started");
    try {
      const { error: failed } = await supabase().auth.signInWithOtp({ email: to, options: { emailRedirectTo: here() } });
      if (failed) return setError(plain(failed));
      setSentTo(to);
      setSentAt(Date.now());
      setCode("");
    } catch (e) {
      setError(plain(e));
    } finally {
      setBusy(false);
    }
  }

  async function check(e: FormEvent) {
    e.preventDefault();
    const token = code.replace(/\D/g, "");
    if (token.length < 6) return setError("Type the whole code from the email.");
    setBusy(true);
    setError(null);
    try {
      const { error: failed } = await supabase().auth.verifyOtp({ email: sentTo!, token, type: "email" });
      if (failed) setError(failed.code === "otp_expired" || failed.status === 403 ? "That code isn’t right, or it has expired. Check it, or ask for a new one." : plain(failed));
    } catch (err) {
      setError(plain(err));
    } finally {
      setBusy(false);
    }
  }

  async function leaveFor(provider: "google" | "apple") {
    setBusy(true);
    setError(null);
    countStep("sign_in_started");
    try {
      const { error: failed } = await supabase().auth.signInWithOAuth({ provider, options: { redirectTo: here() } });
      if (failed) throw failed;
    } catch (e) {
      setError(plain(e));
      setBusy(false);
    }
  }

  if (sentTo)
    return (
      <form className="max-w-md" noValidate onSubmit={check}>
        <h2 className="font-display font-bold text-[1.5rem] tracking-[-0.02em]">Check your email</h2>
        <p className="mt-2 text-muted-ink leading-relaxed">
          We sent a code to <strong className="break-all font-semibold text-ink">{sentTo}</strong>. It can take a minute, and it may be in spam.
        </p>
        <div className="mt-6">
          <Field autoComplete="one-time-code" autoFocus error={error} id="code" inputMode="numeric" label="Code" maxLength={10} onChange={(e) => setCode(e.target.value)} value={code} />
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button busy={busy} type="submit">
            {busy ? "Checking…" : "Continue"}
          </Button>
          <Button disabled={busy} look="plain" onClick={() => send(sentTo)}>
            Send a new code
          </Button>
        </div>
        <button
          className="mt-3 min-h-11 text-[15px] text-muted-ink underline underline-offset-4"
          onClick={() => {
            setSentTo(null);
            setSentAt(0);
            setError(null);
          }}
          type="button"
        >
          Use a different email
        </button>
      </form>
    );

  return (
    <div className="max-w-md">
      <h2 className="font-display font-bold text-[1.5rem] tracking-[-0.02em]">{why ?? "Sign in or make an account"}</h2>
      <p className="mt-2 text-muted-ink leading-relaxed">It’s the same account as the Apex app. No iPhone needed.</p>
      {notice && !error && (
        <div className="mt-5">
          <Notice tone="bad">{notice}</Notice>
        </div>
      )}
      <form
        className="mt-6"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void send(email.trim().toLowerCase());
        }}
      >
        <Field autoComplete="email" error={error} id="email" inputMode="email" label="Email" maxLength={254} onChange={(e) => setEmail(e.target.value)} type="email" value={email} />
        <Button busy={busy} className="mt-4 w-full" type="submit">
          {busy ? "One moment…" : "Email me a code"}
        </Button>
      </form>
      <Button className="mt-3 w-full" disabled={busy} look="plain" onClick={() => leaveFor("google")}>
        <GoogleMark /> Continue with Google
      </Button>
      {APPLE && (
        <Button className="mt-3 w-full" disabled={busy} look="plain" onClick={() => leaveFor("apple")}>
          Continue with Apple
        </Button>
      )}
      <p className="mt-5 text-[14px] text-muted-ink leading-relaxed">
        Already on Apex? Use the same email{APPLE ? " or button" : ""} you signed up with, so your hikes are here.
      </p>
    </div>
  );
}

function Agree({ agreed, error, onChange }: { agreed: boolean; error?: string | null; onChange: (on: boolean) => void }) {
  return (
    <>
      <Check checked={agreed} onChange={onChange}>
        I agree to the{" "}
        <a className="underline underline-offset-4" href="/terms" rel="noreferrer" target="_blank">
          Terms
        </a>{" "}
        and{" "}
        <a className="underline underline-offset-4" href="/privacy" rel="noreferrer" target="_blank">
          Privacy Policy
        </a>
        . No hateful, harassing, sexual or violent content, and no abusing other hikers.
      </Check>
      {error && (
        <p className="mt-1 font-medium text-[14px] text-d5" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

/** Someone whose account is older than today's terms agrees once more. Nothing else is asked. */
function NewTerms() {
  const { session, setProfile } = useAccount();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!agreed) return setError("Agree to the terms to continue.");
    setBusy(true);
    setError(null);
    try {
      const { data, error: failed } = await supabase()
        .from("profiles")
        .update({ terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION, updated_at: new Date().toISOString() })
        .eq("id", session!.user.id)
        .select(PROFILE_COLUMNS)
        .single();
      if (failed) throw failed;
      setProfile(data as Profile);
    } catch (err) {
      setError(plain(err));
      setBusy(false);
    }
  }

  return (
    <form className="max-w-md space-y-6" noValidate onSubmit={save}>
      <div>
        <h2 className="font-display font-bold text-[1.5rem] tracking-[-0.02em]">Our terms have changed</h2>
        <p className="mt-2 text-muted-ink leading-relaxed">They now cover clubs and hikes you import. What you share with friends in the app stays the same.</p>
      </div>
      <div>
        <Agree agreed={agreed} error={error} onChange={setAgreed} />
      </div>
      <Button busy={busy} type="submit">
        {busy ? "Saving…" : "Continue"}
      </Button>
    </form>
  );
}

/** The app's own rules for a new account: 13 or older, a name, a username, and the terms. */
function FinishAccount() {
  const { session, profile, setProfile } = useAccount();
  const given = String(session?.user.user_metadata?.full_name ?? "").slice(0, 40);
  const [name, setName] = useState(profile?.display_name ?? given);
  const [username, setUsername] = useState(profile?.username ?? "");
  const [touched, setTouched] = useState(!!profile);
  const [year, setYear] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ name?: string | null; username?: string | null; year?: string | null; terms?: string | null; all?: string }>({});
  const shown = touched ? username : suggestUsername(name);

  async function save(e: FormEvent) {
    e.preventDefault();
    const thisYear = new Date().getFullYear();
    const next = {
      name: displayNameProblem(name),
      username: usernameProblem(shown),
      year: !/^\d{4}$/.test(year) || Number(year) > thisYear || Number(year) < thisYear - 100 ? "Type the year you were born, like 1998." : oldEnough(Number(year), thisYear) ? null : "You can’t make an Apex account right now.",
      terms: agreed ? null : "Agree to the terms to continue.",
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setBusy(true);
    try {
      const { data, error } = await supabase()
        .from("profiles")
        .upsert({
          id: session!.user.id,
          username: normalizeUsername(shown),
          display_name: name.trim(),
          terms_accepted_at: new Date().toISOString(),
          terms_version: TERMS_VERSION,
          updated_at: new Date().toISOString(),
        })
        .select(PROFILE_COLUMNS)
        .single();
      if (error) setErrors(error.code === "23505" ? { username: "That username is taken. Try another." } : { all: plain(error) });
      else {
        // Someone who hadn't agreed to any terms yet already had one.
        if (!profile) countStep("account_made");
        setProfile(data as Profile);
      }
    } catch (err) {
      setErrors({ all: plain(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="max-w-md space-y-6" noValidate onSubmit={save}>
      <div>
        <h2 className="font-display font-bold text-[1.5rem] tracking-[-0.02em]">Finish your account</h2>
        <p className="mt-2 text-muted-ink leading-relaxed">This is how other hikers know you. You can change it later.</p>
      </div>
      <Field autoComplete="name" error={errors.name} id="name" label="Name" maxLength={40} onChange={(e) => setName(e.target.value)} value={name} />
      <Field
        autoCapitalize="none"
        autoComplete="username"
        error={errors.username}
        hint="Letters, numbers and underscores."
        id="username"
        label="Username"
        maxLength={21}
        onChange={(e) => {
          setTouched(true);
          setUsername(e.target.value);
        }}
        spellCheck={false}
        value={shown}
      />
      <Field error={errors.year} hint="We check it now and don’t keep it." id="year" inputMode="numeric" label="Year you were born" maxLength={4} onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))} value={year} />
      <div>
        <Agree agreed={agreed} error={errors.terms} onChange={setAgreed} />
      </div>
      {errors.all && <Notice tone="bad">{errors.all}</Notice>}
      <Button busy={busy} type="submit">
        {busy ? "Saving…" : "Continue"}
      </Button>
    </form>
  );
}
