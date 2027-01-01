/** What a leader picked from a file, on its way to a club form. Held in this page's memory only, and taken once. */
export interface Carried {
  name: string;
  distance_m: number;
  gain_m: number | null;
  shape: "loop" | "out-and-back" | "point-to-point";
  day: string | null;
}
let held: Carried | null = null;
export const carry = (c: Carried) => void (held = c);
export function take(): Carried | null {
  const c = held;
  held = null;
  return c;
}
