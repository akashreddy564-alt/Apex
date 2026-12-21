-- 055: search trails by length, climb, time and difficulty, and sort them. (Applied Dec 20.)
--
-- "easy hikes under 5 miles near Denver", "10 mile loop", "2 hour hike",
-- "2000 ft of gain", "flat trails", "moderate hikes", "longest hikes".
--
-- Lengths: a trail marked loop or out-and-back already has its round-trip
-- length (Angels Landing 5.6 mi, Mount Si 7.6 mi). An unmarked trail is
-- usually one way, so its hike is counted as there and back: twice the
-- length. Climb is the trail's gain as stored. Time is an estimate from both
-- (Naismith: 5 km an hour, plus 10 minutes per 100 m of climb); no catalog
-- trail has a recorded moving time.
--
-- Effort: easier and harder as 050 scored them; moderate is a scored trail
-- that is neither.
--
-- Only adds functions. trails_by_place (053) is left as it is: build 20 and
-- the live update call it with its old arguments, and a new overload would
-- make those calls ambiguous.

create or replace function apex_private.trails_sized(
  here geography, radius_m integer, in_state text, known boolean,
  feature text, effort text, shape text, lim integer, in_area geography,
  min_km real, max_km real, min_gain integer, max_gain integer,
  min_minutes integer, max_minutes integer, sort text
)
returns table (
  id uuid, name text, region text, tag text, well_known boolean,
  lon double precision, lat double precision, away_m double precision,
  hike_km real, gain_m integer, minutes integer
)
language plpgsql
stable
set search_path = public, extensions
set plan_cache_mode = force_custom_plan
set jit = off
set enable_seqscan = off
as $$
declare
  want_state text := nullif(upper(btrim(in_state)), '');
  radius integer := least(greatest(coalesce(radius_m, 64374), 1), 96561);
  want_sort text := case when sort in ('closest', 'shortest', 'longest', 'climb') then sort end;
  -- Well known, or a whole state: best first. Anything else: nearest first.
  by_score boolean := known is true or here is null or in_area is not null;
  -- Among those, 10 miles further away costs 1 point.
  point_m constant double precision := 16093.44;
begin
  if here is null and want_state is null then return; end if;
  if want_sort = 'closest' and here is null then want_sort := null; end if;
  return query
  select x.id, x.name, x.region, x.tag, x.well_known, st_x(x.start), st_y(x.start), x.away,
    x.km::real, x.gain, round(x.km * 12 + coalesce(x.gain, 0) * 0.1)::integer
  from (
    select t.id, t.name, t.region,
      coalesce(trails_sized.feature, s.tag) as tag,
      coalesce(s.well_known, false) as well_known,
      coalesce(t.trailhead::geometry, st_startpoint(t.path::geometry)) as start,
      st_distance(coalesce(t.trailhead, t.path), here) as away,
      coalesce(s.base_score, 0) as score,
      coalesce(s.clutter, false) as clutter,
      coalesce(t.distance_km < 1, false) as short,
      -- There and back for a trail of unknown shape.
      (case when t.shape is null then t.distance_km * 2 else t.distance_km end)::double precision as km,
      t.elevation_gain_m as gain
    from public.trails t
    -- The area's trails first, then the score of each ("offset 0", as in 050).
    left join lateral (select * from apex_private.trail_search r where r.trail_id = t.id offset 0) s on true
    where t.source = 'catalog'
      and not apex_private.not_open(t.name)
      and ((in_area is not null and t.trailhead is not null and st_intersects(t.trailhead, in_area))
        or (in_area is null and (here is null
          or (t.trailhead is not null and st_dwithin(t.trailhead, here, radius))
          or (t.trailhead is null and st_dwithin(t.path, here, radius)))))
      and (want_state is null or t.state = want_state or t.state is null)
      and (want_state is null
        or t.state = want_state
        or (t.state is null and coalesce(s.state, apex_private.state_from_region(t.region, coalesce(t.trailhead, t.path))) = want_state))
      and (known is null or (known and s.well_known) or (not known and s.well_known is not true))
      and (trails_sized.feature is null
        or (trails_sized.feature = 'waterfall' and s.is_waterfall)
        or (trails_sized.feature = 'summit' and s.is_summit)
        or (trails_sized.feature = 'lake' and s.is_lake))
      and (trails_sized.effort is null
        or (trails_sized.effort = 'moderate' and s.trail_id is not null and s.effort is null)
        or s.effort = trails_sized.effort)
      and (trails_sized.shape is null or t.shape = trails_sized.shape)
  ) x
  where (min_km is null or x.km >= min_km)
    and (max_km is null or x.km <= max_km)
    and (min_gain is null or x.gain >= min_gain)
    and (max_gain is null or x.gain <= max_gain)
    and (min_minutes is null or x.km * 12 + coalesce(x.gain, 0) * 0.1 >= min_minutes)
    and (max_minutes is null or x.km * 12 + coalesce(x.gain, 0) * 0.1 <= max_minutes)
  order by
    -- A sort the hiker asked for comes first; clutter still goes last.
    case when want_sort is not null then x.clutter end,
    case when want_sort = 'closest' then x.away end,
    case when want_sort = 'shortest' then x.km end,
    case when want_sort = 'longest' then x.km end desc,
    case when want_sort = 'climb' then x.gain end desc nulls last,
    -- Otherwise as 050: nearest first, short trails after the rest, clutter last.
    case when want_sort is null and not by_score then x.clutter end,
    case when want_sort is null and not by_score then x.short end,
    case when want_sort is null and not by_score then x.away end,
    x.well_known desc,
    x.score - coalesce(x.away, 0) / point_m desc,
    x.name, x.id
  limit least(greatest(coalesce(lim, 30), 1), 50);
  -- Before its trails are scored, an area can't say it has no waterfalls.
  if not found and (trails_sized.feature is not null or trails_sized.effort is not null) and (
    select not bool_or(exists (select 1 from apex_private.trail_search s where s.trail_id = t.id))
    from public.trails t
    where t.source = 'catalog'
      and (here is null
        or (t.trailhead is not null and st_dwithin(t.trailhead, here, radius))
        or (t.trailhead is null and st_dwithin(t.path, here, radius)))
      and (want_state is null or t.state = want_state)
  ) then
    raise exception 'trails here are not scored yet' using errcode = 'object_not_in_prerequisite_state';
  end if;
end;
$$;

revoke all on function apex_private.trails_sized(geography, integer, text, boolean, text, text, text, integer, geography, real, real, integer, integer, integer, integer, text) from public, anon, authenticated;

create or replace function public.find_trails(
  lon double precision default null,
  lat double precision default null,
  radius_m integer default 64374,
  st text default null,
  known boolean default null,
  feature text default null,
  effort text default null,
  shape text default null,
  min_km real default null,
  max_km real default null,
  min_gain_m integer default null,
  max_gain_m integer default null,
  min_minutes integer default null,
  max_minutes integer default null,
  sort text default null,
  lim integer default 30
)
returns table (
  id uuid, name text, region text, tag text, well_known boolean,
  lon double precision, lat double precision, away_m double precision,
  hike_km real, gain_m integer, minutes integer
)
language sql
stable
security definer
set search_path = public, extensions
set jit = off
set work_mem = '16MB'
as $$
  select a.*
  from (select case when find_trails.lon between -180 and 180 and find_trails.lat between -90 and 90
      then st_setsrid(st_makepoint(find_trails.lon, find_trails.lat), 4326)::geography end as g) here
  cross join lateral apex_private.trails_sized(
    here.g, radius_m, st, known, feature, effort, shape, lim, apex_private.park_at(here.g),
    min_km, max_km, min_gain_m, max_gain_m, min_minutes, max_minutes, sort
  ) a;
$$;

revoke all on function public.find_trails(double precision, double precision, integer, text, boolean, text, text, text, real, real, integer, integer, integer, integer, text, integer) from public;
grant execute on function public.find_trails(double precision, double precision, integer, text, boolean, text, text, text, real, real, integer, integer, integer, integer, text, integer) to anon, authenticated;
