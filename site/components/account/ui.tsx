"use client";

import { motion } from "motion/react";
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";

import { initials } from "@/lib/account";
import { buttonClass, type LOOKS } from "@/lib/look";
import { pictureUrl } from "@/lib/supabase";
import { cn } from "@/lib/utils";

export function Button({ look = "main", busy = false, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof LOOKS; busy?: boolean }) {
  return (
    <button aria-busy={busy || undefined} className={buttonClass(look, className)} type="button" {...rest} disabled={rest.disabled || busy}>
      {children}
    </button>
  );
}

export const inputClass =
  "block min-h-12 w-full rounded-xl border border-ink/30 bg-white px-3.5 py-2.5 text-[16px] text-ink placeholder:text-muted-ink aria-invalid:border-d5";

export function Field({ label, hint, error, id, children, ...rest }: InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; hint?: ReactNode; error?: string | null; children?: ReactNode }) {
  const about = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label className="block font-semibold text-[15px]" htmlFor={id}>
        {label}
      </label>
      {hint && (
        <p className="mt-1 text-[14px] text-muted-ink leading-snug" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <div className="mt-2">{children ?? <input aria-describedby={about} aria-invalid={!!error || undefined} className={inputClass} id={id} {...rest} />}</div>
      {error && (
        <p className="mt-2 font-medium text-[14px] text-d5" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}

/** Something to know. Read out when it appears. */
export function Notice({ tone = "note", children, action }: { tone?: "note" | "bad" | "good"; children: ReactNode; action?: ReactNode }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-2xl px-5 py-4 text-[15px] leading-relaxed",
        tone === "bad" ? "bg-d5/10 ring-1 ring-d5/35" : tone === "good" ? "bg-streak/12 ring-1 ring-streak/35" : "bg-raised/70",
      )}
      role={tone === "bad" ? "alert" : "status"}
    >
      <div className="min-w-0 flex-1 basis-56">{children}</div>
      {action}
    </div>
  );
}

export function Face({ name, path, className }: { name: string; path: string | null | undefined; className?: string }) {
  const src = pictureUrl("avatars", path);
  return (
    <span aria-hidden className={cn("relative inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-forest font-semibold text-[14px] text-paper", className)}>
      {initials(name)}
      {/* eslint-disable-next-line @next/next/no-img-element -- already a small square on Apex's own storage */}
      {src && <img alt="" className="absolute inset-0 size-full object-cover" loading="lazy" src={src} />}
    </span>
  );
}

/** Grey shapes where the real thing will be, so nothing jumps. */
export function Bones({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div aria-label="Loading" className={cn("space-y-3", className)} role="status">
      {Array.from({ length: rows }, (_, i) => (
        <div className="h-14 rounded-2xl bg-raised motion-safe:animate-pulse" key={i} style={{ width: `${100 - ((i * 17) % 40)}%` }} />
      ))}
    </div>
  );
}

export function Choice({ name, value, checked, onChange, title, children }: { name: string; value: string; checked: boolean; onChange: () => void; title: string; children?: ReactNode }) {
  return (
    <label className="flex cursor-pointer gap-3.5 rounded-2xl bg-white/45 px-4 py-4 ring-1 ring-line transition-[background-color,box-shadow] duration-200 hover:bg-white/80 has-checked:bg-white has-checked:ring-2 has-checked:ring-forest has-focus-visible:outline-2 has-focus-visible:outline-climb sm:px-5">
      <input checked={checked} className="mt-1 size-[18px] shrink-0 accent-forest" name={name} onChange={onChange} type="radio" value={value} />
      <span className="min-w-0">
        <span className="block font-semibold text-[16px]">{title}</span>
        {children && <span className="mt-0.5 block text-[15px] text-muted-ink leading-relaxed">{children}</span>}
      </span>
    </label>
  );
}

export function Check({ checked, onChange, children, disabled }: { checked: boolean; onChange: (on: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-[15px] leading-relaxed has-disabled:opacity-60">
      <input checked={checked} className="mt-[3px] size-[18px] shrink-0 accent-ink" disabled={disabled} onChange={(e) => onChange(e.target.checked)} type="checkbox" />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

/** One of several that can be on at once. */
export function Chip({ on, onClick, children, disabled }: { on: boolean; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      aria-pressed={on}
      className="press min-h-11 rounded-full bg-white/60 px-4 py-2 text-left font-medium text-[15px] leading-tight ring-1 ring-ink/20 ring-inset hover:bg-white disabled:opacity-50 aria-pressed:bg-forest aria-pressed:text-paper aria-pressed:ring-forest"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

/** A group of choices with its question, read out together. */
export function Ask({ legend, hint, children }: { legend: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="font-semibold text-[15px]">{legend}</legend>
      {hint && <p className="mt-1 text-[14px] text-muted-ink leading-snug">{hint}</p>}
      <div className="mt-3 flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

export function Area({ label, hint, id, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { id: string; label: string; hint?: ReactNode }) {
  return (
    <div>
      <label className="block font-semibold text-[15px]" htmlFor={id}>
        {label}
      </label>
      {hint && (
        <p className="mt-1 text-[14px] text-muted-ink leading-snug" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <textarea aria-describedby={hint ? `${id}-hint` : undefined} className={cn(inputClass, "mt-2")} id={id} rows={3} {...rest} />
    </div>
  );
}

/** Asks once more, in place, before something that's hard to take back. */
export function Confirm({ children, ask, yes, onYes, look = "plain", busy }: { children: ReactNode; ask: ReactNode; yes: string; onYes: () => void | Promise<void>; look?: keyof typeof LOOKS; busy?: boolean }) {
  const [asking, setAsking] = useState(false);
  const [doing, setDoing] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const asked = useRef(false);
  useEffect(() => {
    if (asking) box.current?.focus();
    else if (asked.current) opener.current?.focus();
    asked.current = asking;
  }, [asking]);
  if (!asking)
    return (
      <button aria-busy={busy || undefined} className={buttonClass(look)} disabled={busy} onClick={() => setAsking(true)} ref={opener} type="button">
        {children}
      </button>
    );
  const close = () => setAsking(false);
  return (
    <div className="basis-full rounded-2xl bg-raised/70 px-5 py-4" onKeyDown={(e) => e.key === "Escape" && close()} ref={box} role="group" tabIndex={-1}>
      <p className="max-w-[56ch] text-[15px] leading-relaxed">{ask}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button
          busy={doing}
          className="bg-d5 text-white hover:bg-d5/90"
          onClick={async () => {
            setDoing(true);
            await onYes();
            setDoing(false);
            setAsking(false);
          }}
        >
          {doing ? "One moment…" : yes}
        </Button>
        <Button look="plain" onClick={close}>
          Keep as it is
        </Button>
      </div>
    </div>
  );
}

/** Pick one of a few, in a row. The marker slides to the one you pick. */
export function Tabs<T extends string>({ label, options, value, onChange, dark = false }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (id: T) => void; dark?: boolean }) {
  const mark = useId();
  return (
    <div aria-label={label} className={cn("flex w-fit max-w-full overflow-x-auto rounded-full p-1 [scrollbar-width:none]", dark ? "bg-paper/12" : "bg-raised")} role="group">
      {options.map((o) => (
        <button
          aria-pressed={value === o.id}
          className={cn(
            "press relative min-h-11 shrink-0 whitespace-nowrap rounded-full px-[11px] font-semibold text-[14px] sm:px-4 sm:text-[14.5px]",
            dark ? "text-paper/85 hover:text-paper focus-visible:outline-paper aria-pressed:text-ink" : "text-muted-ink hover:text-ink aria-pressed:text-ink",
          )}
          key={o.id}
          onClick={() => onChange(o.id)}
          type="button"
        >
          {value === o.id && <motion.span className={cn("absolute inset-0 rounded-full", dark ? "bg-paper" : "bg-white shadow-[0_1px_3px_rgb(28_33_30/0.14)]")} layoutId={mark} transition={{ type: "spring", duration: 0.45, bounce: 0.16 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}
