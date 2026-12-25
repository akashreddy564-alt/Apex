import { rpc } from "./supabase";

export type Period = "week" | "month" | "year" | "all";
export type Metric = "gain_m" | "km" | "hikes" | "trails";
export type Role = "owner" | "admin" | "member";

export interface Share {
  hikes: boolean;
  named: boolean;
  trails: boolean;
  imports: boolean;
  since: string | null;
  delay_hours: number;
}
export interface Totals {
  hikes: number;
  km: number;
  gain_m: number;
  people: number;
  trails: number;
  longest_km: number | null;
  average_km: number | null;
}
export interface Week {
  start: string;
  km: number | null;
  gain_m: number | null;
  hikes: number | null;
}
export interface ClubTrail {
  id: string;
  name: string;
  region: string;
  km: number;
  people: number;
  hikes: number;
}
export interface ClubFacts {
  id: string;
  slug: string;
  name: string;
  region: string;
  logo_path: string | null;
  cover_path: string | null;
  visibility: "public" | "private";
  joining: "open" | "approval" | "invite";
  description?: string;
  website?: string | null;
  members?: number;
}
export interface ClubPage {
  club: ClubFacts;
  role: Role | null;
  asked: "requested" | "removed" | null;
  locked: boolean;
  /** Null for visitors while fewer than five people make it up. */
  totals?: Totals | null;
  before?: Totals | null;
  sharing?: number;
  /** Members only: whether any hike has shown here yet. */
  started?: boolean;
  weeks?: Week[];
  trails?: ClubTrail[];
  share?: Share | null;
  mine?: { hikes: number; km: number; gain_m: number; waiting: number };
  favorites?: { trail_id: string; trail_name: string; region: string; avg_score: number; rankers: number; place: number }[];
  recent?: { display_name: string; username: string; avatar_path: string | null; trail: string; trail_id: string; km: number; gain_m: number; day: string }[];
}
export interface BoardRow {
  place: number;
  user_id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  gain_m: number;
  km: number;
  hikes: number;
  trails: number;
  is_me: boolean;
}
export interface MyClub {
  id: string;
  slug: string;
  name: string;
  region: string;
  logo_path: string | null;
  cover_path: string | null;
  role: Role | null;
  members: number | null;
  waiting: number;
  status: "member" | "requested";
}
export interface InvitedTo {
  slug: string;
  name: string;
  region: string;
  description: string;
  logo_path: string | null;
  cover_path: string | null;
  members: number;
}
export type Joined = "joined" | "requested" | "invite_only" | "bad_invite" | "removed" | "full";

export const clubPage = (slug: string, period: Period) => rpc<ClubPage | null>("club_page", { p_slug: slug, p_period: period });
export const clubBoard = (club: string, period: Period, metric: Metric) => rpc<BoardRow[]>("club_board", { p_club: club, p_period: period, p_metric: metric });
export const myClubs = () => rpc<MyClub[]>("my_clubs");
export const joinClub = (slug: string, code: string | null, share: ShareChoice, note = "") => rpc<Joined>("join_club", { p_slug: slug, p_code: code, p_share: toShare(share), p_note: note });

/** How someone counts in a club, as three plain choices instead of six switches. */
export interface ShareChoice {
  how: "named" | "quiet" | "off";
  past: boolean;
  imports: boolean;
  delay: number;
}

export function toShare(c: ShareChoice) {
  const on = c.how !== "off";
  return { hikes: on, named: c.how === "named", trails: c.how === "named", imports: on && c.imports, since: c.past ? "all" : "now", delay_hours: c.delay };
}

export function fromShare(s: Share | null | undefined): ShareChoice {
  return { how: !s?.hikes ? "off" : s.named ? "named" : "quiet", past: !!s?.hikes && s.since === null, imports: s?.imports ?? false, delay: s?.delay_hours ?? 24 };
}

export const JOINED: Record<Exclude<Joined, "joined">, string> = {
  requested: "You’ve asked to join. The club’s leaders will answer, and it will show up in your clubs.",
  invite_only: "This club takes new people by invite link. Ask someone in it to send you one.",
  bad_invite: "This invite link no longer works. Ask the club for a new one.",
  removed: "You can’t join this club.",
  full: "This club is full.",
};

export function slugFrom(name: string): string {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f'’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40)
    .replace(/-$/, "");
}
