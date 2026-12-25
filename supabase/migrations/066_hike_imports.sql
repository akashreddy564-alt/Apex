-- 066: bring hikes in from other apps (Apex Clubs, step 1).
--
-- An imported hike is an ordinary hike_logs row, so the app, rankings and
-- stats already understand it. Three things set it apart:
--
-- 1. Its track never goes in hike_logs.recorded_path. Every board, the
--    "passed you" alert and the invite count read that column as "recorded in
--    Apex", so leaving it empty keeps years of old hikes out of all of them,
--    in installed versions of the app too. It also stops phones downloading
--    hundreds of tracks. The track, thinned on the hiker's device, lives in
--    hike_sources, which only its owner can read.
-- 2. It is hidden from the feed until the hiker chooses otherwise.
-- 3. A hike that matches no catalog trail gets a trail of its own that is
--    private: friends can't read it, unlike a trail added in the app. It has
--    no line and no trailhead, so nothing about it says where it was.
--
-- Safe to run more than once. Needs 065. To take it out: drop the functions
-- and two tables below, run can_read_trail from 019 again, then
-- alter table public.trails drop column private.

-- ---------------------------------------------------------------------------
-- Private trails
-- ---------------------------------------------------------------------------
alter table public.trails add column if not exists private boolean not null default false;
comment on column public.trails.private is 'Only its owner can read it, friends included. Set on trails made by an import.';

-- As in 019, except that friendship doesn't open a private trail.
create or replace function public.can_read_trail(trail uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.trails t
    where t.id = trail
      and (
        t.owner_id is null
        or t.owner_id = auth.uid()
        or (
          not t.private
          and not public.is_blocked_between(auth.uid(), t.owner_id)
          and (
            public.are_friends(auth.uid(), t.owner_id)
            or exists (select 1 from public.hike_logs l where l.trail_id = t.id and l.user_id = auth.uid())
            or exists (select 1 from public.trail_rankings r where r.trail_id = t.id and r.user_id = auth.uid())
          )
        )
      )
  );
$$;
revoke all on function public.can_read_trail(uuid) from public, anon;
grant execute on function public.can_read_trail(uuid) to authenticated;

-- A private trail goes with its last hike.
create or replace function apex_private.drop_unused_private_trail()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.trails t
  where t.id = old.trail_id and t.private and t.owner_id = old.user_id
    and not exists (select 1 from public.hike_logs l where l.trail_id = t.id);
  return null;
end;
$$;
revoke all on function apex_private.drop_unused_private_trail() from public, anon, authenticated;
drop trigger if exists hike_logs_drop_private_trail on public.hike_logs;
create trigger hike_logs_drop_private_trail
  after delete on public.hike_logs
  for each row execute function apex_private.drop_unused_private_trail();

-- ---------------------------------------------------------------------------
-- Tables. Owners read their own; only the functions below write.
-- ---------------------------------------------------------------------------
create table if not exists public.import_batches (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('alltrails', 'garmin', 'gaia', 'hiiker', 'strava', 'apple', 'other')),
  created_at timestamptz not null default now()
);
create index if not exists import_batches_user on public.import_batches (user_id, created_at desc);

-- One row per hike that didn't come from Apex's own recorder or Log. A hike
-- without a row was made in Apex.
create table if not exists public.hike_sources (
  log_id uuid primary key references public.hike_logs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  batch_id uuid references public.import_batches (id) on delete set null,
  platform text not null,
  -- A fingerprint of the activity (its start and shape), made on the device.
  -- The same hike sent twice is refused by the unique key below.
  activity_key text not null check (activity_key ~ '^[0-9a-f]{64}$'),
  -- Null when the file had no times. Such a hike never counts toward a club.
  started_at timestamptz,
  ended_at timestamptz,
  km numeric(7, 2) not null check (km > 0),
  gain_m integer check (gain_m >= 0),
  track geography(LineString, 4326) not null,
  created_at timestamptz not null default now(),
  unique (user_id, activity_key),
  check ((started_at is null) = (ended_at is null)),
  check (ended_at > started_at)
);
create index if not exists hike_sources_user_time on public.hike_sources (user_id, started_at);
create index if not exists hike_sources_batch on public.hike_sources (batch_id);

alter table public.import_batches enable row level security;
alter table public.hike_sources enable row level security;
revoke all on public.import_batches from public, anon, authenticated;
revoke all on public.hike_sources from public, anon, authenticated;
grant select on public.import_batches to authenticated;
grant select on public.hike_sources to authenticated;
drop policy if exists import_batches_own on public.import_batches;
create policy import_batches_own on public.import_batches for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists hike_sources_own on public.hike_sources;
create policy hike_sources_own on public.hike_sources for select to authenticated using (user_id = (select auth.uid()));

-- [[lon, lat], …] as a line, or null when it isn't one.
create or replace function apex_private.line_of(points jsonb)
returns public.geography
language plpgsql
immutable
set search_path = public, extensions
as $$
declare
  line geometry;
begin
  if jsonb_typeof(points) is distinct from 'array' or jsonb_array_length(points) not between 2 and 400 then return null; end if;
  if exists (
    select 1 from jsonb_array_elements(points) p
    where jsonb_typeof(p) <> 'array' or jsonb_typeof(p -> 0) is distinct from 'number' or jsonb_typeof(p -> 1) is distinct from 'number'
      or (p ->> 0)::numeric not between -180 and 180 or (p ->> 1)::numeric not between -90 and 90
  ) then return null; end if;
  select st_setsrid(st_makeline(st_makepoint((p ->> 0)::float8, (p ->> 1)::float8) order by n), 4326) into line
  from jsonb_array_elements(points) with ordinality as e(p, n);
  if st_length(line::geography) < 100 then return null; end if;
  return line::geography;
end;
$$;
revoke all on function apex_private.line_of(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- match_hikes: which catalog trail each hike was, for up to 25 hikes at once.
-- `along` is the share of the hike spent on the trail, `covered` the share of
-- the trail that was hiked. Both high is a match; the app decides the rest.
-- ---------------------------------------------------------------------------
-- Enough for 10,000 hikes and a second go; the work is heavy, so not endless.
insert into apex_private.rate_limits (action, max_count) values ('import_match', 800) on conflict (action) do nothing;
create or replace function public.match_hikes(p_hikes jsonb)
returns table (key text, trail_id uuid, name text, region text, along real, covered real, trail_km numeric)
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if jsonb_typeof(p_hikes) is distinct from 'array' or jsonb_array_length(p_hikes) > 25 then
    raise exception 'Send up to 25 hikes at a time';
  end if;
  perform apex_private.hit('import_match');
  return query
  with hikes as materialized (
    select h ->> 'key' as k, apex_private.line_of(h -> 'line') as line
    from jsonb_array_elements(p_hikes) h
  ),
  -- A degree of longitude shrinks with latitude. Squeezing x by its cosine
  -- makes 60 m the same both ways, so plain (fast) geometry can be used.
  flat as materialized (
    select h.k, st_startpoint(h.line::geometry)::geography as start,
      cos(radians(st_y(st_startpoint(h.line::geometry)))) as squeeze,
      h.line::geometry as g
    from hikes h where h.line is not null
  ),
  near as materialized (
    select f.k, f.squeeze, f.g, t.id
    from flat f
    cross join lateral (
      select a.id from (
        select t.id from public.trails t where t.source = 'catalog' and t.path is not null and st_dwithin(t.trailhead, f.start, 600)
        union
        select t.id from public.trails t where t.source = 'catalog' and st_dwithin(t.path, f.start, 300)
      ) a limit 40
    ) t
    where not exists (select 1 from apex_private.trail_audit x where x.trail_id = t.id and x.verdict = 'road')
  ),
  shapes as materialized (
    select n.k, t.id, t.name, t.region, t.distance_km,
      st_simplify(st_affine(n.g, n.squeeze, 0, 0, 1, 0, 0), 0.00005) as hike,
      st_simplify(st_affine(t.path::geometry, n.squeeze, 0, 0, 1, 0, 0), 0.00005) as trail
    from near n join public.trails t on t.id = n.id
  ),
  scored as (
    select s.*,
      (st_length(st_intersection(s.hike, st_buffer(s.trail, 0.00054, 2))) / nullif(st_length(s.hike), 0))::real as on_it,
      (st_length(st_intersection(s.trail, st_buffer(s.hike, 0.00054, 2))) / nullif(st_length(s.trail), 0))::real as done
    from shapes s
  ),
  best as (
    select b.*, row_number() over (partition by b.k order by least(b.on_it, b.done) desc, b.on_it desc, b.id) as n
    from scored b where b.on_it >= 0.3
  )
  select b.k, b.id, b.name, b.region, b.on_it, b.done, b.distance_km from best b where b.n <= 3 order by b.k, b.n;
end;
$$;

-- ---------------------------------------------------------------------------
-- import_hikes: saves up to 50 hikes. Safe to send again: each hike answers
-- added, duplicate (this file is already in), overlap (another hike of yours
-- covers that time: the same outing from a second app) or invalid.
-- One bad hike never stops the rest.
-- ---------------------------------------------------------------------------
create or replace function public.import_hikes(p_batch uuid, p_platform text, p_hikes jsonb)
returns table (key text, status text, log_id uuid)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := auth.uid();
  h jsonb;
  line geography;
  t0 timestamptz;
  t1 timestamptz;
  length_km numeric;
  hike_km numeric;
  gain integer;
  moving integer;
  hike_name text;
  trail uuid;
  existing uuid;
  new_log uuid;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.profiles p where p.id = uid and p.terms_accepted_at is not null) then
    raise exception 'terms_required';
  end if;
  if jsonb_typeof(p_hikes) is distinct from 'array' or jsonb_array_length(p_hikes) > 50 then
    raise exception 'Send up to 50 hikes at a time';
  end if;
  -- Two tabs importing the same files take turns.
  perform pg_advisory_xact_lock(hashtext('import:' || uid::text));
  if (select count(*) from public.hike_sources s where s.user_id = uid) >= 10000 then
    raise exception 'That''s 10,000 imported hikes, the most one account can hold.';
  end if;
  insert into public.import_batches (id, user_id, platform) values (p_batch, uid, p_platform) on conflict (id) do nothing;
  if not exists (select 1 from public.import_batches b where b.id = p_batch and b.user_id = uid) then
    raise exception 'Start the import again';
  end if;

  for h in select e from jsonb_array_elements(p_hikes) e loop
    key := h ->> 'key';
    status := 'invalid';
    log_id := null;
    begin
      if key is null or key !~ '^[0-9a-f]{64}$' then return next; continue; end if;
      select s.log_id into existing from public.hike_sources s where s.user_id = uid and s.activity_key = key;
      if found then
        -- Saved a moment ago by this same import, but the answer never arrived.
        status := case when exists (select 1 from public.hike_sources s where s.log_id = existing and s.batch_id = p_batch) then 'added' else 'duplicate' end;
        log_id := existing;
        return next; continue;
      end if;

      line := apex_private.line_of(h -> 'line');
      t0 := (h ->> 'started_at')::timestamptz;
      t1 := (h ->> 'ended_at')::timestamptz;
      if line is null or (t0 is null) <> (t1 is null)
        or t1 <= t0 or t1 > now() + interval '1 day' or t0 < '1980-01-01' or t1 - t0 > interval '200 days' then
        return next; continue;
      end if;

      -- The device measured the full track; this line is thinned, so a little
      -- shorter. Anything far from it isn't believed.
      length_km := round((st_length(line) / 1000)::numeric, 2);
      hike_km := round((h ->> 'km')::numeric, 2);
      if hike_km is null or hike_km not between length_km * 0.95 and length_km * 1.4 + 0.2 then hike_km := length_km; end if;
      if hike_km > 9999 then return next; continue; end if;
      -- Same limit as the boards (015): 450 m of climb per km. No heights in the file stays unknown:
      -- greatest() and least() skip nulls, which would make it 0.
      gain := case when h ->> 'gain_m' is not null then least(greatest(round((h ->> 'gain_m')::numeric), 0), round(hike_km * 450))::integer end;
      moving := least(greatest(coalesce((h ->> 'moving_s')::numeric, 0), 0), extract(epoch from t1 - t0))::integer;

      -- The same outing, already here from the app or another platform.
      if t0 is not null then
        select l.id into existing
        from public.hike_logs l
        left join public.hike_sources s on s.log_id = l.id
        cross join lateral (
          select
            case when s.log_id is not null then s.started_at
                 -- Recorded in Apex: stamped when it finished.
                 when l.recorded_path is not null then l.created_at - make_interval(secs => greatest(l.duration_seconds, 60)) end as a,
            case when s.log_id is not null then s.ended_at
                 when l.recorded_path is not null then l.created_at end as b
        ) o
        where l.user_id = uid
          and l.created_at between t0 - interval '2 days' and t1 + interval '200 days'
          and o.a < t1 and o.b > t0
          and least(o.b, t1) - greatest(o.a, t0) >= 0.5 * least(o.b - o.a, t1 - t0)
        limit 1;
        if found then
          status := 'overlap'; log_id := existing;
          return next; continue;
        end if;
      end if;

      hike_name := left(btrim(regexp_replace(coalesce(h ->> 'name', ''), '[[:cntrl:]]+', ' ', 'g')), 80);
      if hike_name = '' then hike_name := 'Imported hike'; end if;

      -- Only a catalog trail can be named; anything else gets a private one.
      select t.id into trail from public.trails t where t.id = (h ->> 'trail_id')::uuid and t.source = 'catalog';
      -- Logged by hand in Apex already: same trail, same day.
      if trail is not null and t0 is not null then
        select l.id into existing
        from public.hike_logs l
        where l.user_id = uid and l.trail_id = trail and l.recorded_path is null and not l.date_unknown
          and not exists (select 1 from public.hike_sources s where s.log_id = l.id)
          and l.created_at between t0 - interval '14 hours' and t1 + interval '14 hours'
        limit 1;
        if found then
          status := 'overlap'; log_id := existing;
          return next; continue;
        end if;
      end if;
      if trail is null then
        -- Hiked before under the same name, from the same place.
        select t.id into trail
        from public.trails t
        join public.hike_logs l on l.trail_id = t.id
        join public.hike_sources s on s.log_id = l.id
        where t.owner_id = uid and t.private and lower(t.name) = lower(hike_name)
          and st_dwithin(st_startpoint(s.track::geometry)::geography, st_startpoint(line::geometry)::geography, 1000)
        limit 1;
      end if;
      if trail is null then
        insert into public.trails (name, region, distance_km, elevation_gain_m, source, owner_id, private)
        values (hike_name, '', greatest(hike_km, 0.01), gain, 'user', uid, true)
        returning id into trail;
      end if;

      insert into public.hike_logs (user_id, trail_id, duration_seconds, created_at, distance_km, elevation_gain_m, hidden, hike_type, date_unknown)
      values (
        uid, trail,
        case when moving > 0 then moving else coalesce(extract(epoch from t1 - t0)::integer, 0) end,
        -- No date: the app's own stand-in, January 1 last year, marked unknown.
        coalesce(t1, date_trunc('year', now()) - interval '1 year' + interval '12 hours'),
        greatest(hike_km, 0.01), gain, true, 'hike', t0 is null
      )
      returning id into new_log;
      insert into public.hike_sources (log_id, user_id, batch_id, platform, activity_key, started_at, ended_at, km, gain_m, track)
      values (new_log, uid, p_batch, p_platform, key, t0, t1, greatest(hike_km, 0.01), gain, line);
      status := 'added';
      log_id := new_log;
    exception when others then
      -- The block above rolled back, so nothing of this hike is left behind.
      status := 'invalid';
      log_id := null;
    end;
    return next;
  end loop;
end;
$$;

-- Takes one import back: its hikes, their rankings where no hike is left (043)
-- and the private trails made for them. Hikes made any other way stay.
create or replace function public.undo_import(p_batch uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  gone integer;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  -- Waits for a save still on its way, so nothing slips in behind the undo.
  perform pg_advisory_xact_lock(hashtext('import:' || auth.uid()::text));
  delete from public.hike_logs l
  using public.hike_sources s
  where s.log_id = l.id and s.batch_id = p_batch and s.user_id = auth.uid() and l.user_id = auth.uid();
  get diagnostics gone = row_count;
  delete from public.import_batches b where b.id = p_batch and b.user_id = auth.uid();
  return gone;
end;
$$;

-- ---------------------------------------------------------------------------
-- Your own hikes on the web
-- ---------------------------------------------------------------------------

-- One measured distance and climb per hike, wherever it came from.
-- source: 'recorded' (Apex GPS), 'import' or 'logged' (typed in).
create or replace function apex_private.hikes_of(person uuid)
returns table (log_id uuid, trail_id uuid, hiked_at timestamptz, km numeric, gain_m integer, seconds integer, source text, platform text, batch_id uuid, hidden boolean)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select l.id, l.trail_id,
    case when l.date_unknown then null else l.created_at end,
    coalesce(s.km, round((st_length(l.recorded_path) / 1000)::numeric, 2), l.distance_km),
    coalesce(s.gain_m, l.elevation_gain_m),
    nullif(l.duration_seconds, 0),
    case when s.log_id is not null then 'import' when l.recorded_path is not null then 'recorded' else 'logged' end,
    s.platform, s.batch_id, l.hidden
  from public.hike_logs l
  left join public.hike_sources s on s.log_id = l.id
  where l.user_id = person;
$$;
revoke all on function apex_private.hikes_of(uuid) from public, anon, authenticated;

create or replace function public.my_hiking_summary()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with h as materialized (select * from apex_private.hikes_of(auth.uid()))
  select jsonb_build_object(
    'hikes', count(*),
    'km', coalesce(sum(h.km), 0),
    'gain_m', coalesce(sum(h.gain_m), 0),
    'trails', count(distinct h.trail_id),
    'imported', count(*) filter (where h.source = 'import'),
    'first_at', min(h.hiked_at),
    'last_at', max(h.hiked_at),
    'longest_km', max(h.km),
    'years', (
      select coalesce(jsonb_agg(jsonb_build_object('year', y.year, 'hikes', y.hikes, 'km', y.km, 'gain_m', y.gain) order by y.year), '[]')
      from (
        select extract(year from hiked_at)::integer as year, count(*) as hikes, coalesce(sum(km), 0) as km, coalesce(sum(gain_m), 0) as gain
        from h where hiked_at is not null group by 1
      ) y
    )
  ) from h where auth.uid() is not null;
$$;

create or replace function public.my_hikes(p_limit integer default 50, p_offset integer default 0)
returns table (log_id uuid, trail_id uuid, name text, region text, hiked_at timestamptz, km numeric, gain_m integer, seconds integer, source text, platform text, hidden boolean, score numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select h.log_id, h.trail_id, t.name, t.region, h.hiked_at, h.km, h.gain_m, h.seconds, h.source, h.platform, h.hidden, r.score
  from apex_private.hikes_of(auth.uid()) h
  join public.trails t on t.id = h.trail_id
  left join public.trail_rankings r on r.user_id = auth.uid() and r.trail_id = h.trail_id and r.hike_type = 'hike'
  where auth.uid() is not null
  order by h.hiked_at desc nulls last, h.log_id
  limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.my_imports()
returns table (id uuid, platform text, created_at timestamptz, hikes integer, km numeric, first_at timestamptz, last_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.platform, b.created_at, count(s.log_id)::integer, coalesce(sum(s.km), 0), min(s.started_at), max(s.started_at)
  from public.import_batches b
  left join public.hike_sources s on s.batch_id = b.id
  where b.user_id = auth.uid()
  group by b.id
  having count(s.log_id) > 0
  order by b.created_at desc;
$$;

revoke all on function public.match_hikes(jsonb) from public, anon;
revoke all on function public.import_hikes(uuid, text, jsonb) from public, anon;
revoke all on function public.undo_import(uuid) from public, anon;
revoke all on function public.my_hiking_summary() from public, anon;
revoke all on function public.my_hikes(integer, integer) from public, anon;
revoke all on function public.my_imports() from public, anon;
grant execute on function public.match_hikes(jsonb) to authenticated;
grant execute on function public.import_hikes(uuid, text, jsonb) to authenticated;
grant execute on function public.undo_import(uuid) to authenticated;
grant execute on function public.my_hiking_summary() to authenticated;
grant execute on function public.my_hikes(integer, integer) to authenticated;
grant execute on function public.my_imports() to authenticated;

-- ---------------------------------------------------------------------------
-- Phones don't get imports yet. Released apps read these two views whole,
-- without paging, and keep their own copy of what they read. Hundreds of
-- imported hikes could push real ones out of the answer, and an import undone
-- on the web would stay on the phone and could be sent back. An app update
-- will read imports on its own terms.
-- ---------------------------------------------------------------------------
-- The view runs as the caller. Signed out there are no rows to read, but the
-- right to look must exist or the whole view fails.
grant select (log_id) on public.hike_sources to anon;
create or replace view public.hike_logs_api
with (security_invoker = true) as
select
  id,
  user_id,
  trail_id,
  duration_seconds,
  photos,
  notes,
  case
    when recorded_path is null then null
    else st_asgeojson(recorded_path)::jsonb
  end as recorded_path,
  created_at,
  distance_km,
  terrain,
  conditions,
  difficulty,
  hike_type,
  elevation_gain_m,
  companions,
  gear,
  hidden,
  date_unknown
from public.hike_logs l
where not exists (select 1 from public.hike_sources s where s.log_id = l.id);

-- As in 052, without private trails.
create or replace view public.trails_api
with (security_invoker = false) as
select
  t.id,
  t.name,
  t.region,
  t.distance_km,
  t.elevation_gain_m,
  t.peak_elevation_m,
  case
    when t.path is null then null::jsonb
    when s.shared then public.trim_route(t.path)
    else st_asgeojson(t.path)::jsonb
  end as path,
  t.elevation_profile,
  t.avg_moving_time_seconds,
  t.created_at,
  t.updated_at,
  t.source,
  t.owner_id,
  t.osm_ref,
  t.shape,
  case
    when s.shared then (
      select case when r is null then null else jsonb_build_object('type', 'Point', 'coordinates', r -> 'coordinates' -> 0) end
      from (select public.trim_route(t.path) as r) x
    )
    when t.trailhead is null then null::jsonb
    else st_asgeojson(t.trailhead)::jsonb
  end as trailhead,
  t.state
from public.trails t
cross join lateral (
  select t.owner_id is not null and t.owner_id is distinct from (select auth.uid()) as shared
) s
where auth.uid() is not null
  and (t.owner_id is null or t.owner_id = (select auth.uid()) or public.can_read_trail(t.id))
  and not t.private;
