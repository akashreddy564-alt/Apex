import type { Period } from "./clubs";
import { rpc } from "./supabase";

/** Someone who came and shares their name with the club. */
export interface Came {
  display_name: string;
  username: string;
  avatar_path: string | null;
}
interface Facts {
  id: string;
  title: string;
  hiked_on: string;
  km: number | null;
  gain_m: number | null;
  /** From a leader's GPS, not typed in. */
  measured: boolean;
  trail: string | null;
  region: string;
  /** Still taking confirmations. */
  open: boolean;
}
/** What a club hike's link opens. The people are there for members only. */
export interface Outing extends Facts {
  club: { slug: string; name: string };
  member: boolean;
  came?: number;
  names?: Came[];
  there?: boolean;
  share?: "named" | "quiet" | "off";
  own_hike?: boolean;
}
export interface OutingRow extends Facts {
  came: number;
  names: Came[];
  there: boolean;
  /** Admins only: the link's code. */
  code?: string;
}
export interface OutingList {
  outings: number;
  times: number;
  km: number;
  list: OutingRow[];
}

export const outing = (code: string) => rpc<Outing | null>("club_outing", { p_code: code });
export const outings = (club: string, period: Period) => rpc<OutingList>("club_outings_list", { p_club: club, p_period: period });
export const confirmOuting = (id: string, there: boolean) => rpc<null>("confirm_outing", { p_outing: id, p_there: there });

export { amount, whoCame } from "./outingRules";
