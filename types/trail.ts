/**
 * Apex domain types — mirrors supabase/migrations/001_initial_schema.sql
 * and 004_bucket_ranking.sql.
 */

import type { Bucket } from '@/lib/ranking';

export type { Bucket };

export interface GeoJSONPosition {
  /** [longitude, latitude] or [longitude, latitude, altitude] */
  0: number;
  1: number;
  2?: number;
  length: 2 | 3;
}

export interface GeoJSONLineString {
  type: 'LineString';
  coordinates: [number, number][] | [number, number, number][];
}

export interface ElevationSample {
  distance_m: number;
  elevation_m: number;
}

export type TrailSource = 'catalog' | 'user';
export type TrailShape = 'loop' | 'out-and-back' | 'point-to-point';

export interface Trail {
  id: string;
  name: string;
  region: string;
  /** Null when the trail has no measured distance. Never store 0 for that. */
  distance_km: number | null;
  elevation_gain_m: number | null;
  peak_elevation_m: number | null;
  /** Canonical trail path as GeoJSON LineString */
  path: GeoJSONLineString;
  elevation_profile: ElevationSample[];
  avg_moving_time_seconds: number | null;
  created_at: string;
  updated_at: string;
  /** Absent on demo trails. 'user' trails come from the hiker's own hike. */
  source?: TrailSource;
  /** Set on user trails only. */
  owner_id?: string | null;
  /** OSM ways the catalog line was built from, e.g. `way/1,2`. */
  osm_ref?: string | null;
  shape?: TrailShape | null;
  /** [lon, lat]. Catalog lines start here. */
  trailhead?: [number, number] | null;
}

export interface HikeLog {
  id: string;
  user_id: string;
  trail_id: string;
  duration_seconds: number;
  photos: string[];
  notes: string | null;
  recorded_path: GeoJSONLineString | null;
  created_at: string;
  /** Optional past-hike details. Absent on older logs. */
  distance_km?: number | null;
  terrain?: string[];
  conditions?: string[];
  /** Gear you used (lib/hikeDetails cleanGear). */
  gear?: string[];
  /** Profile ids of people you hiked with (friends or people you follow). */
  companions?: string[];
  difficulty?: string | null;
  hike_type?: string | null;
  /** Climb the phone measured on a recorded hike. Leaderboards use it. */
  elevation_gain_m?: number | null;
  /** Past hike with no day. Local only; the stamp stays off this week and the feed. */
  date_unknown?: boolean;
  /** Hidden from the feed: no post. Stats and boards still count it. */
  hidden?: boolean;
}

export interface TrailRanking {
  id: string;
  user_id: string;
  trail_id: string;
  /** Part of the ranking key. Opponents are chosen inside one type. */
  hike_type: string;
  bucket: Bucket;
  /** Fractional index. Lower sorts first inside the bucket. */
  position: string;
  /** Stored 0–10 score. Present for every hike, including buckets of 1 or 2. */
  score: number;
  comparison_count: number;
  updated_at: string;
  /** Your difficulty rating, 1 Easy … 5 Very strenuous (lib/difficulty). */
  difficulty?: number | null;
}

export interface PairwiseComparison {
  id: string;
  user_id: string;
  session_id: string;
  hike_type: string;
  challenger_trail_id: string;
  opponent_trail_id: string;
  result: 'new' | 'opponent' | 'too_close' | 'skip';
  context_log_id: string | null;
  created_at: string;
}

/** Trail joined with the current user's ranking row (if any) */
export interface RankedTrail extends Trail {
  ranking: TrailRanking | null;
}

export interface TrailTelemetry {
  peak_elevation_m: number | null;
  elevation_gain_m: number | null;
  distance_km: number | null;
  avg_moving_time_seconds: number | null;
}

export type ComparisonChoice = 'challenger' | 'opponent' | 'too_close' | 'skip';

export interface ComparisonRound {
  challenger: Trail;
  opponent: Trail;
  /** Binary-search bounds into the sorted ranking list */
  low: number;
  high: number;
}

export interface LeaderboardEntry {
  trail: Trail;
  ranking: TrailRanking;
  /** Stored 0–10 score. The row label may still show the bucket name. */
  score: number;
  /** 1-based rank inside the bucket. */
  ordinal: number;
  isNew?: boolean;
}
