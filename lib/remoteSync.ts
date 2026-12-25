import AsyncStorage from '@react-native-async-storage/async-storage';

import { dropUnreadableFriendTrails, isFriendTrail } from '@/lib/friendTrails';
import { asLineString, isUuid, keepAltitude, lineStringToEwkt, newId } from '@/lib/geo';
import { isMissingNeighbour, listPlacement, serverListRows } from '@/lib/listPlace';
import { shouldPost } from '@/lib/postRules';
import { DEFAULT_HIKE_TYPE, withStoredScores } from '@/lib/ranking';
import { unloggedRankedTrails } from '@/lib/rankingCleanup';
import { supabase } from '@/lib/supabase';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';
import type { HikeLog, PairwiseComparison, Trail, TrailRanking } from '@/types/trail';

const OUTBOX_KEY = 'apex-sync-outbox';

type OutboxKind = 'trail' | 'log' | 'logDelete' | 'ranking' | 'comparison' | 'post';

interface OutboxEntry {
  kind: OutboxKind;
  id: string;
  attempts: number;
  /** A post's batch: the other past hikes logged with it. */
  batch?: string[];
  /**
   * The account signed in when it was queued; null when signed out. Missing
   * only on entries queued before this was kept: the account signed in at the
   * first flush after the update takes those, so hikes already waiting on a
   * phone still go up, and from then on nothing is without an owner.
   */
  uid?: string | null;
}

let outbox: OutboxEntry[] = [];
let outboxLoaded = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
/** Hikes deleted this run, so a pull already in flight can't bring one back. */
const deletedThisRun = new Set<string>();
/** Trails whose last hike was deleted this run, for the same reason. */
const unhikedThisRun = new Set<string>();

export interface SyncResult {
  ok: boolean;
  message: string;
}

function num(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function optionalNum(value: unknown): number | null {
  if (value == null) return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function point(value: unknown): [number, number] | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as { type?: unknown; coordinates?: unknown };
  if (record.type !== 'Point' || !Array.isArray(record.coordinates)) return null;
  const [lon, lat] = record.coordinates as unknown[];
  return typeof lon === 'number' && typeof lat === 'number' ? [lon, lat] : null;
}

const SHAPES = new Set(['loop', 'out-and-back', 'point-to-point']);

export function mapTrail(row: Record<string, unknown>): Trail | null {
  if (typeof row.id !== 'string' || typeof row.name !== 'string') return null;
  const source = row.source === 'user' ? 'user' : 'catalog';
  const path = asLineString(row.path);
  const trailhead = point(row.trailhead);
  // A user trail may lack a line (a past hike logged without GPS), and so may a
  // catalog trail added by hand (049, 061), which always has its trailhead.
  if (!path && source !== 'user' && !trailhead) return null;
  const profile = Array.isArray(row.elevation_profile) ? row.elevation_profile : [];
  return {
    id: row.id,
    name: row.name,
    region: typeof row.region === 'string' ? row.region : '',
    distance_km: optionalNum(row.distance_km),
    elevation_gain_m: optionalNum(row.elevation_gain_m),
    peak_elevation_m: optionalNum(row.peak_elevation_m),
    path: path ?? { type: 'LineString', coordinates: [] },
    elevation_profile: profile
      .map((sample) => {
        if (!sample || typeof sample !== 'object') return null;
        const point = sample as { distance_m?: unknown; elevation_m?: unknown };
        return {
          distance_m: num(point.distance_m),
          elevation_m: num(point.elevation_m),
        };
      })
      .filter((sample): sample is Trail['elevation_profile'][number] => sample !== null),
    avg_moving_time_seconds:
      row.avg_moving_time_seconds == null ? null : num(row.avg_moving_time_seconds),
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: String(row.updated_at ?? new Date().toISOString()),
    source,
    owner_id: typeof row.owner_id === 'string' ? row.owner_id : null,
    osm_ref: typeof row.osm_ref === 'string' ? row.osm_ref : null,
    shape: typeof row.shape === 'string' && SHAPES.has(row.shape) ? (row.shape as Trail['shape']) : null,
    trailhead,
  };
}

async function userId(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  const uid = data.session?.user.id ?? null;
  // A failed refresh isn't a sign-out: what's queued now is still that account's.
  if (uid || !error) lastKnownUid = uid;
  return uid;
}
/** Who `userId` last found, so an upload can be marked the moment it's queued. Null when signed out. */
let lastKnownUid: string | null = null;

/** Pull trails, logs, rankings, and comparisons. No-ops without a session. */
export async function pullRemote(): Promise<SyncResult> {
  if (!supabase) return { ok: true, message: 'Local mode' };
  const uid = await userId();
  if (!uid) return { ok: true, message: 'Signed out' };
  await reidUnsyncedLogs(uid);

  const [ownRes, sharedRes, logsRes, ranksRes, pairsRes] = await Promise.all([
    // Your own trails: a quick read by owner.
    supabase.from('trails_api').select('*').eq('source', 'user').eq('owner_id', uid),
    // Friends' trails as well. This read can be slow; a failure here must not
    // stop the sync, or nothing below (merge, uploads) ever runs.
    supabase.from('trails_api').select('*').eq('source', 'user'),
    supabase.from('hike_logs_api').select('*').eq('user_id', uid),
    supabase.from('trail_rankings').select('*').eq('user_id', uid),
    supabase.from('pairwise_comparisons').select('*').eq('user_id', uid),
  ]);

  const error = ownRes.error || logsRes.error || ranksRes.error || pairsRes.error;
  if (error) {
    // Hikes and rankings made on this phone still go up.
    void flushOutbox();
    return { ok: false, message: error.message };
  }

  const remoteTrails = [
    ...new Map(
      [...(ownRes.data ?? []), ...(sharedRes.error ? [] : (sharedRes.data ?? []))]
        .map((row) => mapTrail(row as Record<string, unknown>))
        .filter((trail): trail is Trail => trail !== null)
        .map((trail) => [trail.id, trail] as const),
    ).values(),
  ];
  await loadOutbox();
  const dirty = new Set(outbox.map((entry) => `${entry.kind}:${entry.id}`));
  // A hike deleted here whose delete hasn't reached the server yet stays gone.
  const deleted = new Set([...dirtyIds(dirty, 'logDelete'), ...deletedThisRun]);
  const serverLogs = (logsRes.data ?? []).map((row) => mapLog(row as Record<string, unknown>));
  const remoteLogs = serverLogs.filter((log) => !deleted.has(log.id));
  const remoteRanks = (ranksRes.data ?? [])
    .map((row) => mapRanking(row as Record<string, unknown>))
    .filter((row): row is TrailRanking => row !== null);
  const remotePairs = (pairsRes.data ?? [])
    .map((row) => mapPair(row as Record<string, unknown>))
    .filter((row): row is PairwiseComparison => row !== null);

  const local = useTrailCache.getState();
  const dirtyTrails = dirtyIds(dirty, 'trail');
  const localLogs = new Map(local.logs.map((log) => [log.id, log]));
  const logs = mergeById(
    local.logs,
    remoteLogs.map((log) => ({ ...log, recorded_path: keepAltitude(localLogs.get(log.id)?.recorded_path, log.recorded_path) })),
    dirtyIds(dirty, 'log'),
  );
  // A friend's trail goes once they unfriend or block you, unless you hiked it.
  // Only judged when the friends' read came back; otherwise keep what's here.
  const trails =
    remoteTrails.length === 0
      ? local.trails
      : sharedRes.error
        ? mergeById(local.trails, remoteTrails, dirtyTrails)
        : dropUnreadableFriendTrails(
          mergeById(local.trails, remoteTrails, dirtyTrails),
          new Set(remoteTrails.map((trail) => trail.id)),
          uid,
          new Set([...dirtyTrails, ...logs.map((log) => log.trail_id)]),
        );
  useTrailCache.setState({ trails, logs });
  useRankingStore.setState({
    rankings: withStoredScores(
      mergeById(
        useRankingStore.getState().rankings,
        remoteRanks,
        dirtyIds(dirty, 'ranking'),
      ),
    ),
    comparisons: mergeById(
      useRankingStore.getState().comparisons,
      remotePairs,
      dirtyIds(dirty, 'comparison'),
    ),
  });

  // A ranking the server still holds stays even with no hike here: the hike may
  // be waiting to upload from another phone. Only ones the server no longer has,
  // or whose hike was deleted on this phone, leave the list. The server removes
  // its own copy when a last hike is deleted (043).
  const serverRanked = new Set(remoteRanks.map((row) => row.trail_id));
  const deletedHere = new Set([
    ...unhikedThisRun,
    ...serverLogs.filter((log) => deleted.has(log.id)).map((log) => log.trail_id),
  ]);
  dropLocalRankings(
    unloggedRankedTrails(useRankingStore.getState().rankings, useTrailCache.getState().logs).filter(
      (id) => !serverRanked.has(id) || deletedHere.has(id),
    ),
  );
  // A row carrying your account id came from the server. If it's gone there
  // while its hike isn't, it was lost, not deleted: send it again.
  const serverHiked = new Set(remoteLogs.map((log) => log.trail_id));
  for (const row of useRankingStore.getState().rankings) {
    if (row.user_id === uid && !serverRanked.has(row.trail_id) && serverHiked.has(row.trail_id)) {
      enqueue('ranking', row.id);
    }
  }
  void flushOutbox();
  await fetchReferencedCatalog();

  return {
    ok: true,
    message: trails.length === 0 ? 'No remote trails yet' : `${trails.length} trails`,
  };
}

/**
 * Past hikes used to get a `log-<time>` id. The server only takes UUIDs, so
 * sync skipped them and they lived on this phone alone. Give each a real id
 * and send it.
 */
async function reidUnsyncedLogs(uid: string): Promise<void> {
  const { logs } = useTrailCache.getState();
  if (logs.every((log) => isUuid(log.id))) return;
  // Only the account that claimed this phone's hikes gets them, the same rule
  // as uploadLocalOnce: a second account signing in never receives them.
  try {
    if ((await AsyncStorage.getItem(LOCAL_OWNER_KEY)) !== uid) return;
  } catch {
    return;
  }
  const renamed = new Map<string, string>();
  const next = logs.map((log) => {
    if (isUuid(log.id)) return log;
    const id = newId();
    renamed.set(log.id, id);
    return { ...log, id };
  });
  useTrailCache.setState({ logs: next });
  const { comparisons } = useRankingStore.getState();
  if (comparisons.some((row) => row.context_log_id && renamed.has(row.context_log_id))) {
    useRankingStore.setState({
      comparisons: comparisons.map((row) =>
        row.context_log_id && renamed.has(row.context_log_id) ? { ...row, context_log_id: renamed.get(row.context_log_id)! } : row,
      ),
    });
  }
  await loadOutbox();
  for (const id of renamed.values()) enqueue('log', id);
}

/** Trails a hike or ranking points at but this phone hasn't seen yet: catalog ones, and your own. */
async function fetchReferencedCatalog(): Promise<void> {
  if (!supabase) return;
  const cache = useTrailCache.getState();
  const ids = new Set([
    ...cache.logs.map((log) => log.trail_id),
    ...useRankingStore.getState().rankings.map((row) => row.trail_id),
  ]);
  const missingAny = [...ids].filter((id) => isUuid(id) && !cache.getTrail(id));
  // Your own (or a friend's) trail by id. Without it the hike and its ranking stay hidden.
  for (let i = 0; i < missingAny.length; i += 200) {
    const { data, error } = await supabase.from('trails_api').select('*').in('id', missingAny.slice(i, i + 200));
    if (error || !Array.isArray(data)) break;
    useTrailCache
      .getState()
      .rememberTrails(
        data.map((row) => mapTrail(row as Record<string, unknown>)).filter((t): t is Trail => t !== null),
      );
  }
  const missing = missingAny.filter((id) => !useTrailCache.getState().getTrail(id));
  for (let i = 0; i < missing.length; i += 200) {
    const { data, error } = await supabase.rpc('catalog_trails', { ids: missing.slice(i, i + 200) });
    if (error || !Array.isArray(data)) return;
    useTrailCache
      .getState()
      .rememberTrails(
        data.map((row) => mapTrail(row as Record<string, unknown>)).filter((t): t is Trail => t !== null),
      );
  }
}

/** Remote rows fill in; local rows that are missing remotely or still unsent stay. */
function mergeById<T extends { id: string }>(
  local: T[],
  remote: T[],
  dirty: Set<string>,
): T[] {
  const localById = new Map(local.map((row) => [row.id, row]));
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const row of remote) {
    seen.add(row.id);
    const kept = dirty.has(row.id) ? localById.get(row.id) : undefined;
    merged.push(kept ?? row);
  }
  for (const row of local) {
    if (!seen.has(row.id)) merged.push(row);
  }
  return merged;
}

function dirtyIds(dirty: Set<string>, kind: OutboxKind): Set<string> {
  const ids = new Set<string>();
  for (const key of dirty) {
    if (key.startsWith(`${kind}:`)) ids.add(key.slice(kind.length + 1));
  }
  return ids;
}

function mapLog(row: Record<string, unknown>): HikeLog {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    trail_id: String(row.trail_id),
    duration_seconds: num(row.duration_seconds),
    photos: Array.isArray(row.photos) ? row.photos.map(String) : [],
    notes: row.notes == null ? null : String(row.notes),
    recorded_path: asLineString(row.recorded_path),
    created_at: String(row.created_at ?? new Date().toISOString()),
    distance_km: optionalNum(row.distance_km),
    terrain: Array.isArray(row.terrain) ? row.terrain.map(String) : [],
    conditions: Array.isArray(row.conditions) ? row.conditions.map(String) : [],
    gear: Array.isArray(row.gear) ? row.gear.map(String) : [],
    companions: Array.isArray(row.companions) ? row.companions.map(String) : [],
    difficulty: row.difficulty == null ? null : String(row.difficulty),
    hike_type: row.hike_type == null ? null : String(row.hike_type),
    elevation_gain_m: optionalNum(row.elevation_gain_m),
    hidden: row.hidden === true,
    date_unknown: row.date_unknown === true,
  };
}

function mapRanking(row: Record<string, unknown>): TrailRanking | null {
  const bucket = row.bucket;
  if (bucket !== 'loved' && bucket !== 'fine' && bucket !== 'disliked') return null;
  if (typeof row.position !== 'string' || typeof row.trail_id !== 'string') return null;
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    trail_id: row.trail_id,
    hike_type: typeof row.hike_type === 'string' ? row.hike_type : 'hike',
    bucket,
    position: row.position,
    comparison_count: num(row.comparison_count),
    score: num(row.score),
    updated_at: String(row.updated_at ?? new Date().toISOString()),
    difficulty: typeof row.difficulty === 'number' ? row.difficulty : null,
  };
}

function mapPair(row: Record<string, unknown>): PairwiseComparison | null {
  const result = row.result;
  if (result !== 'new' && result !== 'opponent' && result !== 'too_close' && result !== 'skip') {
    return null;
  }
  if (
    typeof row.session_id !== 'string' ||
    typeof row.challenger_trail_id !== 'string' ||
    typeof row.opponent_trail_id !== 'string'
  ) {
    return null;
  }
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    session_id: row.session_id,
    hike_type: typeof row.hike_type === 'string' ? row.hike_type : 'hike',
    challenger_trail_id: row.challenger_trail_id,
    opponent_trail_id: row.opponent_trail_id,
    result,
    context_log_id: row.context_log_id == null ? null : String(row.context_log_id),
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
}

/** A trail the hiker made. Catalog rows are never written from the app. */
export async function pushTrail(trail: Trail): Promise<void> {
  if (trail.source !== 'user') return;
  await loadOutbox();
  if (await sendTrail(trail)) dequeue('trail', trail.id);
  else enqueue('trail', trail.id);
}

export async function pushLog(log: HikeLog): Promise<void> {
  await loadOutbox();
  if (await sendLog(log)) dequeue('log', log.id);
  else enqueue('log', log.id);
}

/**
 * Deletes one of your hikes: off this phone now, and off the server (its feed
 * post goes with it). Offline, the delete waits in the outbox.
 */
export async function deleteLog(id: string): Promise<void> {
  deletedThisRun.add(id);
  const trailId = useTrailCache.getState().logs.find((log) => log.id === id)?.trail_id;
  useTrailCache.getState().removeLog(id);
  // Your last hike of a trail takes the trail off your ranked list too.
  if (trailId && !useTrailCache.getState().logs.some((log) => log.trail_id === trailId)) {
    unhikedThisRun.add(trailId);
    void dropRanking(trailId);
  }
  await loadOutbox();
  dequeue('log', id);
  dequeue('post', id);
  if (await sendLogDelete(id)) dequeue('logDelete', id);
  else enqueue('logDelete', id);
}

/** Takes these trails off the ranked list on this phone only. */
function dropLocalRankings(trailIds: readonly string[]): TrailRanking[] {
  if (trailIds.length === 0) return [];
  const gone = new Set(trailIds);
  const rankings = useRankingStore.getState().rankings;
  const dropped = rankings.filter((row) => gone.has(row.trail_id));
  if (dropped.length === 0) return [];
  useRankingStore.setState({ rankings: withStoredScores(rankings.filter((row) => !gone.has(row.trail_id))) });
  for (const row of dropped) dequeue('ranking', row.id);
  return dropped;
}

/**
 * Takes one trail off your ranked list here and on the server, once you delete
 * your last hike of it. Never call this for a trail that merely has no hike on
 * this phone: the hike may be on another one, still waiting to upload.
 */
async function dropRanking(trailId: string): Promise<void> {
  await loadOutbox();
  if (dropLocalRankings([trailId]).length === 0 || !supabase || !isUuid(trailId)) return;
  const uid = await userId();
  if (!uid) return;
  await supabase.from('trail_rankings').delete().eq('user_id', uid).in('trail_id', [trailId]);
}

async function sendLogDelete(id: string): Promise<boolean> {
  if (!supabase || !isUuid(id)) return true;
  const uid = await userId();
  if (!uid) return false;
  const { error } = await supabase.from('hike_logs').delete().eq('id', id).eq('user_id', uid);
  return !error;
}

export async function pushRanking(ranking: TrailRanking): Promise<void> {
  await pushRankings([ranking]);
}

/** One upsert for every row whose score changed, including the bucket a hike left. */
export async function pushRankings(rankings: TrailRanking[]): Promise<void> {
  if (rankings.length === 0) return;
  await loadOutbox();
  if (await sendRankings(rankings)) {
    for (const ranking of rankings) dequeue('ranking', ranking.id);
  } else {
    for (const ranking of rankings) enqueue('ranking', ranking.id);
  }
}

export async function pushAllRankings(): Promise<void> {
  await pushRankings(useRankingStore.getState().rankings);
}

export async function pushComparison(comparison: PairwiseComparison): Promise<void> {
  await loadOutbox();
  if (comparison.context_log_id) {
    const log = useTrailCache.getState().logs.find((row) => row.id === comparison.context_log_id);
    if (log) await pushLog(log);
  }
  if (await sendComparison(comparison)) dequeue('comparison', comparison.id);
  else enqueue('comparison', comparison.id);
}

async function sendTrail(trail: Trail): Promise<boolean> {
  if (!supabase || trail.source !== 'user' || !isUuid(trail.id)) return true;
  const uid = await userId();
  if (!uid) return false;
  // A friend's trail is theirs to write; it's already on the server.
  if (isFriendTrail(trail, uid)) return true;
  const { error } = await supabase.from('trails').upsert({
    id: trail.id,
    name: trail.name,
    region: trail.region,
    distance_km: trail.distance_km,
    elevation_gain_m: trail.elevation_gain_m == null ? null : Math.round(trail.elevation_gain_m),
    peak_elevation_m: trail.peak_elevation_m,
    path: trail.path.coordinates.length >= 2 ? lineStringToEwkt(trail.path) : null,
    elevation_profile: trail.elevation_profile,
    avg_moving_time_seconds: trail.avg_moving_time_seconds,
    source: 'user',
    owner_id: uid,
    trailhead: trail.trailhead ? `SRID=4326;POINT(${trail.trailhead[0]} ${trail.trailhead[1]})` : null,
    created_at: trail.created_at,
    updated_at: trail.updated_at,
  });
  return !error;
}

async function sendLog(log: HikeLog): Promise<boolean> {
  if (!supabase || !isUuid(log.id) || !isUuid(log.trail_id)) return true;
  const uid = await userId();
  if (!uid) return false;
  // The log points at the trail, so a user trail has to exist first.
  const trail = useTrailCache.getState().trails.find((row) => row.id === log.trail_id);
  if (trail?.source === 'user') {
    if (!(await sendTrail(trail))) return false;
    dequeue('trail', trail.id);
  }
  const row: Record<string, unknown> = {
    id: log.id,
    user_id: uid,
    trail_id: log.trail_id,
    // Every value inside the table's checks, so a send can't be refused forever.
    duration_seconds: Math.max(0, Math.round(log.duration_seconds || 0)),
    photos: log.photos.filter((photo) => photo.startsWith('sb:')),
    notes: log.notes,
    recorded_path: log.recorded_path ? lineStringToEwkt(log.recorded_path) : null,
    created_at: log.created_at,
    distance_km: log.distance_km != null && log.distance_km > 0 ? log.distance_km : null,
    terrain: log.terrain ?? [],
    conditions: log.conditions ?? [],
    gear: (log.gear ?? []).slice(0, 12),
    companions: (log.companions ?? []).filter(isUuid).slice(0, 10),
    difficulty: log.difficulty ?? null,
    hike_type: log.hike_type ?? null,
    elevation_gain_m: log.elevation_gain_m == null ? null : Math.max(0, Math.round(log.elevation_gain_m)),
    hidden: log.hidden === true,
    date_unknown: log.date_unknown === true,
  };
  let { error } = await supabase.from('hike_logs').upsert(row);
  if (error && /date_unknown/.test(error.message)) {
    // 046 hasn't run yet. Sync the rest.
    delete row.date_unknown;
    ({ error } = await supabase.from('hike_logs').upsert(row));
  }
  if (error && /hidden/.test(error.message)) {
    // 038 hasn't run yet. Sync the rest.
    delete row.hidden;
    ({ error } = await supabase.from('hike_logs').upsert(row));
  }
  if (error && /elevation_gain_m/.test(error.message)) {
    // 012 hasn't run yet. Sync the rest; the climb goes up on the next send.
    delete row.elevation_gain_m;
    ({ error } = await supabase.from('hike_logs').upsert(row));
  }
  return !error;
}

function rankingRow(ranking: TrailRanking, uid: string): Record<string, unknown> | null {
  if (!isUuid(ranking.trail_id)) return null;
  const row: Record<string, unknown> = {
    user_id: uid,
    trail_id: ranking.trail_id,
    hike_type: ranking.hike_type,
    bucket: ranking.bucket,
    position: ranking.position,
    score: ranking.score,
    comparison_count: ranking.comparison_count,
    updated_at: ranking.updated_at,
  };
  if (ranking.difficulty !== undefined) row.difficulty = ranking.difficulty;
  if (isUuid(ranking.id)) row.id = ranking.id;
  return row;
}

async function sendRankings(rankings: TrailRanking[]): Promise<boolean> {
  if (!supabase) return true;
  const uid = await userId();
  if (!uid) return false;
  const rows = rankings.flatMap((ranking) => {
    const row = rankingRow(ranking, uid);
    return row ? [row] : [];
  });
  if (rows.length === 0) return true;
  const { error } = await supabase
    .from('trail_rankings')
    .upsert(rows, { onConflict: 'user_id,trail_id,hike_type' });
  return !error;
}

async function sendComparison(comparison: PairwiseComparison): Promise<boolean> {
  if (
    !supabase ||
    !isUuid(comparison.session_id) ||
    !isUuid(comparison.challenger_trail_id) ||
    !isUuid(comparison.opponent_trail_id)
  ) {
    return true;
  }
  const uid = await userId();
  if (!uid) return false;
  const challengerWins = comparison.result === 'new' || comparison.result === 'too_close';
  const row: Record<string, unknown> = {
    user_id: uid,
    session_id: comparison.session_id,
    hike_type: comparison.hike_type,
    challenger_trail_id: comparison.challenger_trail_id,
    opponent_trail_id: comparison.opponent_trail_id,
    result: comparison.result,
    winner_trail_id:
      comparison.result === 'skip'
        ? null
        : challengerWins
          ? comparison.challenger_trail_id
          : comparison.opponent_trail_id,
    loser_trail_id:
      comparison.result === 'skip'
        ? null
        : challengerWins
          ? comparison.opponent_trail_id
          : comparison.challenger_trail_id,
    // A hike deleted since has no row to point at; the comparison still counts.
    context_log_id:
      comparison.context_log_id &&
      isUuid(comparison.context_log_id) &&
      useTrailCache.getState().logs.some((log) => log.id === comparison.context_log_id)
        ? comparison.context_log_id
        : null,
    created_at: comparison.created_at,
  };
  if (isUuid(comparison.id)) row.id = comparison.id;
  const { error } = await supabase.from('pairwise_comparisons').upsert(row);
  return !error;
}

async function loadOutbox(): Promise<void> {
  if (outboxLoaded) return;
  outboxLoaded = true;
  try {
    const raw = await AsyncStorage.getItem(OUTBOX_KEY);
    const parsed = raw ? (JSON.parse(raw) as OutboxEntry[]) : [];
    outbox = Array.isArray(parsed) ? parsed : [];
  } catch {
    outbox = [];
  }
}

async function saveOutbox(): Promise<void> {
  await AsyncStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox));
}

function enqueue(kind: OutboxKind, id: string): void {
  if (outbox.some((entry) => entry.kind === kind && entry.id === id)) {
    scheduleRetry();
    return;
  }
  // Every push asks who's signed in before it can fail and queue.
  outbox.push({ kind, id, attempts: 0, uid: lastKnownUid });
  void saveOutbox();
  scheduleRetry();
}

function dequeue(kind: OutboxKind, id: string): void {
  const next = outbox.filter((entry) => entry.kind !== kind || entry.id !== id);
  if (next.length === outbox.length) return;
  outbox = next;
  void saveOutbox();
}

function scheduleRetry(): void {
  if (retryTimer || outbox.length === 0) return;
  // Quick retries for a blip; something refused again and again waits 10 min
  // instead of hammering the server every 30 s for as long as the app is open.
  const attempts = Math.min(...outbox.map((entry) => entry.attempts));
  const wait = attempts >= 8 ? 600_000 : Math.min(30_000, 1000 * 2 ** Math.min(attempts, 5));
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void flushOutbox();
  }, wait);
}

/** The one account this phone's signed-out data belongs to, once claimed. */
const LOCAL_OWNER_KEY = 'apex-local-owner';

/**
 * The first account to sign in on this phone claims everything made signed
 * out (user trails, hikes, rankings, comparisons) and uploads it. Runs once
 * per phone: a second account signing in later never receives the first
 * person's hikes. Anything that fails to send stays in the outbox.
 */
export async function uploadLocalOnce(): Promise<void> {
  if (!supabase) return;
  const uid = await userId();
  if (!uid) return;
  try {
    if (await AsyncStorage.getItem(LOCAL_OWNER_KEY)) return;
    await AsyncStorage.setItem(LOCAL_OWNER_KEY, uid);
  } catch {
    return;
  }
  await loadOutbox();
  const { trails, logs } = useTrailCache.getState();
  const { rankings, comparisons } = useRankingStore.getState();
  // Trails first: logs and rankings point at them.
  const queued: [OutboxKind, string[]][] = [
    ['trail', trails.filter((trail) => trail.source === 'user' && !isFriendTrail(trail, uid)).map((trail) => trail.id)],
    ['log', logs.map((log) => log.id)],
    ['ranking', rankings.map((ranking) => ranking.id)],
    ['comparison', comparisons.map((comparison) => comparison.id)],
  ];
  for (const [kind, ids] of queued) {
    for (const id of ids) {
      if (!outbox.some((entry) => entry.kind === kind && entry.id === id)) {
        outbox.push({ kind, id, attempts: 0, uid });
      }
    }
  }
  await saveOutbox();
  await flushOutbox();
}

export async function flushOutbox(): Promise<void> {
  await loadOutbox();
  const claimedBy = await AsyncStorage.getItem(LOCAL_OWNER_KEY).catch(() => null);
  for (const entry of [...outbox]) {
    // Read again for each one: the account can change partway through.
    const uid = await userId().catch(() => null);
    if (entry.uid === undefined && uid) entry.uid = uid;
    // Made signed out: it belongs to whoever claimed this phone's hikes, as in `uploadLocalOnce`.
    const theirs = uid === null || (entry.uid ?? claimedBy) !== uid;
    // Another account's waits for them to sign back in. Counted as a try, so retries slow down.
    const ok = theirs ? false : await sendOutboxEntry(entry);
    if (ok) {
      dequeue(entry.kind, entry.id);
    } else {
      entry.attempts += 1;
      await saveOutbox();
    }
  }
  scheduleRetry();
}

const postListeners = new Set<() => void>();

/** Called each time one of your hikes reaches the feed, so Home can show it at once. */
export function onPosted(listener: () => void): () => void {
  postListeners.add(listener);
  return () => postListeners.delete(listener);
}

/**
 * Posts a hike to friends' feeds, ranked or not, once its ranking step is
 * over. The post id is the hike's id, and it keeps the score from now.
 * `batch` is the other past hikes logged with it: one post for all of them.
 */
export async function pushPost(logId: string, batch: string[] = []): Promise<void> {
  const log = useTrailCache.getState().logs.find((row) => row.id === logId);
  if (log && shouldPost(log)) {
    await loadOutbox();
    if (await sendPost(logId, batch)) dequeue('post', logId);
    else enqueuePost(logId, batch);
  }
  // Sent or safely in the outbox: nothing left to remember.
  heldThisRun.delete(logId);
  await releaseHeld(logId);
}

const HELD_POSTS_KEY = 'apex-held-posts';
/** `uid` is the account that logged it; null when signed out. */
interface HeldPost {
  id: string;
  uid: string | null;
}
/** Held since this launch: their ranking step may still be open. */
const heldThisRun = new Set<string>();

async function readHeld(): Promise<HeldPost[]> {
  try {
    const parsed: unknown = JSON.parse((await AsyncStorage.getItem(HELD_POSTS_KEY)) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((row): row is HeldPost => typeof row?.id === 'string') : [];
  } catch {
    return [];
  }
}

async function writeHeld(held: HeldPost[]): Promise<void> {
  await AsyncStorage.setItem(HELD_POSTS_KEY, JSON.stringify(held)).catch(() => undefined);
}

/**
 * Remembers hikes whose post waits for the details and ranking steps, so
 * closing the app halfway through can't keep them off the feed for good.
 */
export async function holdPosts(ids: string[]): Promise<void> {
  for (const id of ids) heldThisRun.add(id);
  const uid = await userId();
  const held = await readHeld();
  await writeHeld([...held.filter((row) => !ids.includes(row.id)), ...ids.map((id) => ({ id, uid }))]);
}

async function releaseHeld(id: string): Promise<void> {
  const held = await readHeld();
  if (held.some((row) => row.id === id)) await writeHeld(held.filter((row) => row.id !== id));
}

/**
 * Posts hikes an earlier run held and never got to post. Only from the account
 * that logged them; ones made signed out go to the account that claimed this
 * phone's hikes, the same rule as `uploadLocalOnce`.
 */
export async function postHeldHikes(): Promise<void> {
  const uid = await userId();
  if (!uid) return;
  const claimedBy = await AsyncStorage.getItem(LOCAL_OWNER_KEY).catch(() => null);
  for (const held of await readHeld()) {
    if (heldThisRun.has(held.id) || (held.uid ?? claimedBy) !== uid) continue;
    await pushPost(held.id);
  }
}

function enqueuePost(id: string, batch: string[]): void {
  if (!outbox.some((entry) => entry.kind === 'post' && entry.id === id)) {
    outbox.push({ kind: 'post', id, attempts: 0, batch, uid: lastKnownUid });
    void saveOutbox();
  }
  scheduleRetry();
}

/** Hides a hike from the feed (or shows it again). Hiding takes its post down. */
export async function setHikeHidden(logId: string, hidden: boolean): Promise<void> {
  useTrailCache.getState().updateLog(logId, { hidden });
  await loadOutbox();
  if (hidden) dequeue('post', logId);
  const log = useTrailCache.getState().logs.find((row) => row.id === logId);
  if (log) await pushLog(log);
  if (hidden && supabase && isUuid(logId)) {
    // The server's trigger does this too; this makes it immediate.
    await supabase.from('posts').delete().eq('id', logId);
  }
  // Shown again: it posts again (as of now, with today's ranking).
  if (!hidden) await pushPost(logId);
}

async function sendPost(logId: string, batch: string[] = []): Promise<boolean> {
  if (!supabase || !isUuid(logId)) return true;
  const { logs } = useTrailCache.getState();
  const log = logs.find((row) => row.id === logId);
  if (!log || !isUuid(log.trail_id) || !shouldPost(log)) return true;
  const rankings = useRankingStore.getState().rankings;
  // The trail's ranking, if it has one. A skipped or unranked hike posts without.
  const ranking = rankings.find(
    (row) => row.trail_id === log.trail_id && row.hike_type === DEFAULT_HIKE_TYPE,
  );
  const uid = await userId();
  if (!uid) return false;
  // The post points at the hike (and its batch), so they go up first.
  if (!(await sendLog(log))) return false;
  dequeue('log', log.id);
  const batchIds: string[] = [];
  for (const id of batch) {
    const other = logs.find((row) => row.id === id);
    if (!other || other.id === log.id || !isUuid(other.id) || !shouldPost(other) || other.date_unknown) continue;
    if (!(await sendLog(other))) return false;
    dequeue('log', other.id);
    batchIds.push(other.id);
  }
  const bucketSize = ranking
    ? rankings.filter((row) => row.bucket === ranking.bucket && row.hike_type === ranking.hike_type).length
    : 1;
  // Where it landed on the whole list right now: "#2 of 14, just above Angels Landing".
  // Counted over the list the server holds, so it matches what friends see on your page.
  const placement = ranking ? listPlacement(serverListRows(rankings), ranking.trail_id) : null;
  const row = {
    id: log.id,
    user_id: uid,
    trail_id: log.trail_id,
    bucket: ranking?.bucket ?? null,
    score: ranking ? Math.round(ranking.score * 100) / 100 : null,
    bucket_size: Math.max(1, bucketSize),
    // No day picked: the post says nothing about when, rather than a made-up day.
    hiked_at: log.date_unknown ? null : log.created_at,
    list_rank: placement?.rank ?? null,
    list_size: placement?.size ?? null,
    above_trail_id: placement?.aboveTrailId ?? null,
    below_trail_id: placement?.belowTrailId ?? null,
    batch_log_ids: batchIds,
  };
  // Re-ranking later never rewrites what friends already saw.
  const send = (body: typeof row) => supabase!.from('posts').upsert(body, { onConflict: 'id', ignoreDuplicates: true });
  let { error } = await send(row);
  // A neighbour trail the server doesn't have (deleted, or never uploaded) must
  // not hold the post back forever: keep the rank, drop the neighbours.
  if (isMissingNeighbour(error)) ({ error } = await send({ ...row, above_trail_id: null, below_trail_id: null }));
  // Without a profile yet (no username), this fails and retries until there is one.
  if (!error) postListeners.forEach((listener) => listener());
  return !error;
}

async function sendOutboxEntry(entry: OutboxEntry): Promise<boolean> {
  if (entry.kind === 'post') return sendPost(entry.id, entry.batch ?? []);
  if (entry.kind === 'logDelete') return sendLogDelete(entry.id);
  if (entry.kind === 'trail') {
    const trail = useTrailCache.getState().trails.find((row) => row.id === entry.id);
    return trail ? sendTrail(trail) : true;
  }
  if (entry.kind === 'log') {
    const log = useTrailCache.getState().logs.find((row) => row.id === entry.id);
    return log ? sendLog(log) : true;
  }
  if (entry.kind === 'ranking') {
    const ranking = useRankingStore.getState().rankings.find((row) => row.id === entry.id);
    return ranking ? sendRankings([ranking]) : true;
  }
  const comparison = useRankingStore
    .getState()
    .comparisons.find((row) => row.id === entry.id);
  if (!comparison) return true;
  if (comparison.context_log_id) {
    const log = useTrailCache.getState().logs.find((row) => row.id === comparison.context_log_id);
    if (log && !(await sendLog(log))) return false;
  }
  return sendComparison(comparison);
}
