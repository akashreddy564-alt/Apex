"use client";

import { useSyncExternalStore } from "react";

export type Units = "mi" | "km";
const KEY = "apex-units";
const listeners = new Set<() => void>();

function read(): Units {
  let saved: string | null = null;
  try {
    saved = window.localStorage.getItem(KEY);
  } catch {
    // Storage can be off; the browser's own region still decides.
  }
  if (saved === "mi" || saved === "km") return saved;
  return /-(US|GB|LR|MM)\b/i.test(navigator.language) || navigator.language === "en" ? "mi" : "km";
}

export function setUnits(units: Units) {
  try {
    window.localStorage.setItem(KEY, units);
  } catch {
    // Nothing to do: it just won't be remembered.
  }
  listeners.forEach((l) => l());
}

export function useUnits(): Units {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => "mi",
  );
}

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const tenth = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const count = (n: number) => whole.format(n);
export const plural = (n: number, one: string, many = `${one}s`) => `${whole.format(n)} ${n === 1 ? one : many}`;
export const climbValue = (m: number, u: Units) => whole.format(u === "mi" ? m * 3.28084 : m);
/** Two figures, for numbers the server already rounded: 25,262 ft would look exact. */
const rough = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 2 });
export const roughClimb = (m: number, u: Units) => rough.format(u === "mi" ? m * 3.28084 : m);
export const roughDistance = (km: number, u: Units) => rough.format(u === "mi" ? km * 0.621371 : km);
export const climbUnit = (u: Units) => (u === "mi" ? "ft" : "m");
export const climb = (m: number, u: Units) => `${climbValue(m, u)} ${climbUnit(u)}`;
export function distanceValue(km: number, u: Units) {
  const d = u === "mi" ? km * 0.621371 : km;
  return d >= 100 ? whole.format(d) : tenth.format(d);
}
export const distance = (km: number, u: Units) => `${distanceValue(km, u)} ${u}`;

/** "Dec 19", or "Dec 19, 2024" when it wasn't this year. `day` is a date, or a moment. */
export function shortDate(day: string): string {
  const plain = /^\d{4}-\d{2}-\d{2}$/.test(day);
  const d = new Date(plain ? `${day}T12:00:00` : day);
  const thisYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: thisYear ? undefined : "numeric" });
}
