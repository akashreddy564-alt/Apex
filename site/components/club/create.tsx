"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button, Field, inputClass, Notice } from "@/components/account/ui";
import { slugFrom } from "@/lib/clubs";
import { plain, rpc } from "@/lib/supabase";

export function CreateClub() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [region, setRegion] = useState("");
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; slug?: string; all?: string }>({});
  const slug = typed ?? slugFrom(name);

  async function make(e: FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return setErrors({ name: "Give the club a name." });
    if (!/^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$/.test(slug)) return setErrors({ slug: "Use 3 to 40 letters, numbers and dashes." });
    setBusy(true);
    setErrors({});
    try {
      if (!(await rpc<boolean>("club_slug_free", { p_slug: slug }))) {
        setErrors({ slug: "That address is taken. Try another." });
        return setBusy(false);
      }
      await rpc("create_club", { p_slug: slug, p_name: name, p_region: region, p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      router.push(`/clubs/${slug}`);
    } catch (err) {
      setErrors({ all: plain(err) });
      setBusy(false);
    }
  }

  return (
    <form className="max-w-xl space-y-6" noValidate onSubmit={make}>
      <Field autoComplete="organization" error={errors.name} id="club-name" label="Club name" maxLength={80} onChange={(e) => setName(e.target.value)} value={name} />
      <Field hint="A town, a school or a range. Leave it empty if you like." id="region" label="Where you hike" maxLength={80} onChange={(e) => setRegion(e.target.value)} value={region} />
      <Field error={errors.slug} hint="This can’t be changed later." id="slug" label="Web address">
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-[15px] text-muted-ink">/clubs/</span>
          <input aria-describedby="slug-hint" aria-invalid={!!errors.slug || undefined} autoCapitalize="none" autoComplete="off" className={inputClass} id="slug" maxLength={40} onChange={(e) => setTyped(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} spellCheck={false} value={slug} />
        </div>
      </Field>
      <p className="text-[15px] text-muted-ink leading-relaxed">Only make a page for a club you help run.</p>
      {errors.all && <Notice tone="bad">{errors.all}</Notice>}
      <Button busy={busy} type="submit">
        {busy ? "Making it…" : "Start the club"}
      </Button>
    </form>
  );
}
