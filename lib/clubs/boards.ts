/** Choosing which hikes a board shows. The same steps and distances as the app (lib/boardFilter.ts). */
import { EFFORTS } from "./club.ts";

export interface Board {
  trail_id: string;
  trail_name: string;
  region: string;
  /** Your own score, or the group's average. */
  score: number;
  place: number;
  /** Place with nothing filtered. Only on your own list. */
  overall?: number;
  rankers?: number;
  distance_m: number | null;
  gain_m: number | null;
  level: number | null;
  /** The numbers are from your own hike: Apex doesn't know the whole trail. */
  own?: boolean;
  total: number;
}
/** Edges in each unit, and a few metres' room: a trail kept as 4.83 km is the 3-mile one. */
const EDGES = { mi: [3, 6, 10], km: [5, 10, 16] } as const;
const ROOM_M = 8;
export function bands(u: "mi" | "km"): { label: string; min_m?: number; max_m?: number }[] {
  const e = EDGES[u].map((n) => n * (u === "mi" ? 1609.344 : 1000));
  const n = EDGES[u];
  return [
    { label: `Under ${n[0]} ${u}`, max_m: Math.round(e[0]! - ROOM_M) },
    { label: `${n[0]} to ${n[1]} ${u}`, min_m: Math.round(e[0]! - ROOM_M), max_m: Math.round(e[1]! - ROOM_M) },
    { label: `${n[1]} to ${n[2]} ${u}`, min_m: Math.round(e[1]! - ROOM_M), max_m: Math.round(e[2]! - ROOM_M) },
    { label: `${n[2]} ${u} or more`, min_m: Math.round(e[2]! - ROOM_M) },
  ];
}
/** "#2 of 14 moderate hikes" */
export function placeWords(place: number, total: number, level: string | null, more: boolean): string {
  const kind = level === "none" ? "unrated " : level ? `${EFFORTS[Number(level)]!.toLowerCase()} ` : "";
  return `#${place} of ${total} ${kind}hike${total === 1 ? "" : "s"}${more ? " in this range" : ""}`;
}
