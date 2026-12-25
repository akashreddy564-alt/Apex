import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

import { initials } from "@/lib/account";
import { pictureUrl } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const LOOKS = {
  main: "bg-ink text-paper hover:bg-ink-2",
  plain: "border border-ink/25 bg-transparent text-ink hover:bg-raised",
  danger: "border border-d5/40 bg-transparent text-d5 hover:bg-d5/8",
};

export function buttonClass(look: keyof typeof LOOKS = "main", className?: string) {
  return cn(
    "press inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-center font-semibold text-[15px] leading-tight disabled:cursor-not-allowed disabled:opacity-50",
    LOOKS[look],
    className,
  );
}

export function Button({ look = "main", busy = false, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof LOOKS; busy?: boolean }) {
  return (
    <button aria-busy={busy || undefined} className={buttonClass(look, className)} type="button" {...rest} disabled={rest.disabled || busy}>
      {children}
    </button>
  );
}

export const inputClass =
  "block min-h-12 w-full rounded-lg border border-ink/30 bg-white px-3.5 py-2.5 text-[16px] text-ink placeholder:text-muted-ink aria-invalid:border-d5";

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
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-l-4 bg-raised/70 px-4 py-3 text-[15px] leading-relaxed",
        tone === "bad" ? "border-d5" : tone === "good" ? "border-streak" : "border-faint",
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
        <div className="h-12 rounded-lg bg-raised motion-safe:animate-pulse" key={i} style={{ width: `${100 - ((i * 17) % 40)}%` }} />
      ))}
    </div>
  );
}

export function Choice({ name, value, checked, onChange, title, children }: { name: string; value: string; checked: boolean; onChange: () => void; title: string; children?: ReactNode }) {
  return (
    <label className="flex cursor-pointer gap-3.5 border-line border-b px-1 py-4 last:border-b-0 has-checked:bg-white has-focus-visible:outline-2 has-focus-visible:outline-climb sm:px-3">
      <input checked={checked} className="mt-1 size-[18px] shrink-0 accent-ink" name={name} onChange={onChange} type="radio" value={value} />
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

/** Pick one of a few, in a row. */
export function Tabs<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div aria-label={label} className="-mx-1 flex max-w-full overflow-x-auto" role="group">
      {options.map((o) => (
        <button
          aria-pressed={value === o.id}
          className="min-h-11 shrink-0 whitespace-nowrap border-transparent border-b-2 px-3 font-medium text-[15px] text-muted-ink hover:text-ink aria-pressed:border-climb aria-pressed:text-ink"
          key={o.id}
          onClick={() => onChange(o.id)}
          type="button"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
