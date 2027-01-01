import { cn } from "./utils";

/** Class names shared by server and client parts. */
export const LOOKS = {
  main: "bg-ink text-paper hover:bg-ink-2",
  plain: "border border-ink/25 bg-transparent text-ink hover:bg-raised",
  danger: "border border-d5/40 bg-transparent text-d5 hover:bg-d5/8",
};

export function buttonClass(look: keyof typeof LOOKS = "main", className?: string) {
  return cn(
    "press inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-center font-semibold text-[15px] leading-tight disabled:cursor-not-allowed disabled:opacity-50",
    LOOKS[look],
    className,
  );
}

export const HEAD = "font-display font-extrabold text-[clamp(1.8rem,3.4vw,2.5rem)] leading-[1.02] tracking-[-0.035em]";
export const CARD = "rounded-2xl bg-white ring-1 ring-line";
