import type { ASKS, DOES } from "./clubCalls";

export type Do = keyof typeof DOES;
export type Ask = keyof typeof ASKS;
export type Answer<T> = { ok: true; data: T } | { ok: false; message: string; /** The session is over. */ out?: boolean };

export type Role = "owner" | "admin" | "leader" | "member";
export const ROLES: Record<Role, string> = { owner: "Owner", admin: "Admin", leader: "Leader", member: "Member" };
const LEVEL: Record<Role, number> = { owner: 4, admin: 3, leader: 2, member: 1 };
/** Only for what to draw. The database checks every change itself. */
export const atLeast = (have: Role, need: Role) => LEVEL[have] >= LEVEL[need];

export const PACES = { social: "Social pace", steady: "Steady pace", vigorous: "Vigorous pace" } as const;
export type Pace = keyof typeof PACES;
export const PACE_MEANS: Record<Pace, string> = { social: "Easy to talk, stops for anyone", steady: "Keeps moving, regular stops", vigorous: "Brisk, few stops" };
export const SHAPES = { loop: "Loop", "out-and-back": "Out and back", "point-to-point": "Point to point", unknown: "Shape not set" } as const;
export type Shape = keyof typeof SHAPES;
export const TERRAIN = { paved: "Paved", smooth: "Smooth", rocky: "Rocky", roots: "Roots", steep: "Steep", crossings: "Creek crossings", scramble: "Scrambling", exposed: "Exposed" } as const;
export type Ground = keyof typeof TERRAIN;
/** The Park Service's Shenandoah steps, the same words the app uses. */
export const EFFORTS = ["Easiest", "Moderate", "Moderately strenuous", "Strenuous", "Very strenuous"] as const;
export const effort = (level: number | null | undefined) => (level == null ? "Not rated" : EFFORTS[level]!);

/** Counts kept vague on purpose, so no one person's answer can be worked out. */
export type Told = { n: number; counts?: Record<string, number>; others?: number; most?: string; mixed?: boolean } | null;

export interface Route {
  id: string;
  status: "draft" | "shared" | "retired";
  name: string;
  area: string;
  shape: Shape;
  distance_m: number;
  gain_m: number | null;
  level: number | null;
  pace: Pace | null;
  terrain: Ground[];
  warnings: string;
  revision: number;
  updated_at: string;
  trail: { id: string; name: string } | null;
  led: number;
  last_led: string | null;
  again: Told;
  seen: { body: string; seen_on: string } | null;
  saved: boolean;
}
export type Reason = "distance" | "level" | "pace" | "climb" | "place" | "saved" | "new" | "again" | "mine" | "loved";
export type Missing = "level" | "climb" | "pace" | "terrain" | "place";
export interface Found extends Route {
  away_m: number | null;
  missing: Missing[];
  why: Reason[];
  lovers: number | null;
}
export interface RoutePage extends Route {
  club: ClubRef;
  leads: boolean;
  notes: { id: string; body: string; seen_on: string; mine: boolean }[];
  hikes: { id: string; title: string; hike_on: string; status: string }[];
}
export interface ClubRef {
  id: string;
  slug: string;
  name: string;
}
export interface MyAnswer {
  attended: "full" | "partial" | "skipped";
  partial_m: number | null;
  again: "yes" | "maybe" | "no" | null;
  felt: "easier" | "right" | "harder" | null;
  reasons: string[];
  version: number;
  check: boolean;
  note: string | null;
}
export interface Outing {
  id: string;
  status: "draft" | "published" | "closed" | "cancelled";
  version: number;
  title: string;
  hike_on: string;
  pace: Pace | null;
  route_id: string;
  route_name: string;
  area: string;
  shape: Shape;
  distance_m: number;
  gain_m: number | null;
  level: number | null;
  terrain: Ground[];
  warnings: string;
  note: string;
  noted_on: string | null;
  signup_url: string | null;
  done: { distance_m: number; gain_m: number | null; as_planned: boolean; route: { id: string; name: string } | null; variation: string; corrected_at: string | null; correction: string } | null;
  answer: MyAnswer | null;
}
export interface OutingPage extends Outing {
  leads: boolean;
  club: ClubRef & { today: string };
  took: { people: number; full?: number; part?: number; participant_m?: number } | null;
  felt: Told;
  notes: { person: string; name: string; body: string; sent_at: string }[] | null;
}
export interface Sum {
  hikes: number;
  route_m: number;
  told: number;
  participant_m: number;
}
export interface Home {
  club: ClubRef & { region: string; about: string; today: string };
  role: Role;
  offered: boolean;
  next: Outing | null;
  recent: Outing | null;
  to_answer: number;
  routes: number;
  shortlists: { id: string; title: string; shared: boolean }[];
  sums: { year: Sum; all: Sum };
  lead: { to_close: { id: string; title: string; hike_on: string }[]; drafts: number; draft_routes: number; hikes: number } | null;
  admin: { waiting: number; people: number; links: number } | null;
}
export interface MyClubs {
  clubs: (ClubRef & { region: string; role: Role; waiting: number; offered: boolean })[];
  requests: { ref: string; state: "pending" | "rejected" | "removed"; asked_at: string }[];
  closed: { id: string; name: string; archived_at: string }[];
}
export interface ClubSettings extends ClubRef {
  region: string;
  about: string;
  time_zone: string;
  role: Role;
  approved: number;
  pending: number;
  offer: { name: string; expires_at: string } | null;
  log: { action: string; at: string; by: string; person: string | null }[];
}
export interface Person {
  user_id: string;
  display_name: string;
  username: string;
  role: Role;
  ref: string;
  state: string;
  may_ask: boolean;
  asked_at: string;
}
export interface Invite {
  id: string;
  label: string;
  created_at: string;
  expires_at: string;
  state: "live" | "expired" | "revoked";
  asked: number;
}
export interface Wants {
  levels?: string[];
  min_m?: number;
  max_m?: number;
  max_gain_m?: number;
  paces?: Pace[];
  avoid?: Ground[];
}
export interface Search {
  id: string;
  name: string;
  wants: Wants;
}
export interface Shortlist {
  id: string;
  title: string;
  note: string;
  shared: boolean;
  leads: boolean;
  club: ClubRef;
  routes: Route[];
}
