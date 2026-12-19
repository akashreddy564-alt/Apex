-- Park search: a search that lands on a national park lists the trails that
-- start inside the park, best known first, instead of everything within
-- 40 miles of the park's centre.
--
-- Boundaries: National Park Service, "nps_boundary" (Land Resources Division),
-- public domain, 437 features (429 units), simplified to about 200 m, loaded
-- below.
-- No app change: trails_by_place sees that its point is a park from
-- find_places and passes the park's area down. Safe to run more than once.

create table if not exists apex_private.park_areas (
  code text primary key,
  name text not null,
  kind text,
  state text,
  area geography(MultiPolygon, 4326) not null
);
create index if not exists park_areas_area_gix on apex_private.park_areas using gist (area);
create index if not exists park_areas_name_idx on apex_private.park_areas (lower(name));
revoke all on apex_private.park_areas from public, anon, authenticated;

-- Load the boundaries straight from the Park Service. The http extension is on
-- only for this step. A unit in several pieces becomes one MultiPolygon.
create extension if not exists http with schema extensions;
select extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '90000');
with resp as (
  select content::jsonb as j from extensions.http_get('https://services1.arcgis.com/fBc8EJBxQRMcHlei/arcgis/rest/services/NPS_Land_Resources_Division_Boundary_and_Tract_Data_Service/FeatureServer/2/query?where=1%3D1&outFields=UNIT_CODE,UNIT_NAME,UNIT_TYPE,STATE&maxAllowableOffset=0.002&geometryPrecision=5&outSR=4326&f=geojson&resultRecordCount=2000')
), f as (
  select x -> 'properties' ->> 'UNIT_CODE' code, x -> 'properties' ->> 'UNIT_NAME' name, x -> 'properties' ->> 'UNIT_TYPE' kind, x -> 'properties' ->> 'STATE' state,
    st_collectionextract(st_makevalid(st_setsrid(st_geomfromgeojson((x -> 'geometry')::text), 4326)), 3) g
  from resp, jsonb_array_elements(resp.j -> 'features') x where x -> 'geometry' <> 'null'::jsonb
)
insert into apex_private.park_areas(code, name, kind, state, area)
select code, min(name), min(kind), min(state), st_multi(st_collectionextract(st_collect(g), 3))::geography
from f group by code
on conflict (code) do update set name = excluded.name, kind = excluded.kind, state = excluded.state, area = excluded.area;
drop extension http;

drop function if exists public.trails_by_place(double precision, double precision, integer, text, boolean, text, text, text, integer);
drop function if exists apex_private.trails_around(geography, integer, text, boolean, text, text, text, integer);

create or replace function apex_private.trails_around(
  here geography, radius_m integer, in_state text, known boolean,
  feature text, effort text, shape text, lim integer,
  in_area geography default null
)
returns table (
  id uuid, name text, region text, tag text, well_known boolean,
  lon double precision, lat double precision, away_m double precision
)
language plpgsql
stable
set search_path = public, extensions
set plan_cache_mode = force_custom_plan
set jit = off
set enable_seqscan = off
as $$
declare
  want_state text := nullif(upper(btrim($3)), '');
  radius integer := least(greatest(coalesce($2, 64374), 1), 96561);
  -- Well known, or a whole state: best first. Anything else: nearest first.
  by_score boolean := $4 is true or $1 is null or $9 is not null;
  -- Among those, 10 miles further away costs 1 point.
  point_m constant double precision := 16093.44;
begin
  if $1 is null and want_state is null then return; end if;
  return query
  select x.id, x.name, x.region, x.tag, x.well_known, st_x(x.start), st_y(x.start), x.away
  from (
    select t.id, t.name, t.region,
      -- The feature asked for, when one was.
      coalesce($5, s.tag) as tag,
      coalesce(s.well_known, false) as well_known,
      coalesce(t.trailhead::geometry, st_startpoint(t.path::geometry)) as start,
      st_distance(coalesce(t.trailhead, t.path), $1) as away,
      coalesce(s.base_score, 0) as score,
      coalesce(s.clutter, false) as clutter,
      coalesce(t.distance_km < 1, false) as short
    from public.trails t
    -- The area's trails first, then the score of each. As a plain join, a filter
    -- made Postgres start from every waterfall trail in the country. "offset 0"
    -- keeps this apart.
    left join lateral (select * from apex_private.trail_search r where r.trail_id = t.id offset 0) s on true
    where t.source = 'catalog'
      and not apex_private.not_open(t.name)
      -- Inside a park's boundary (053), or within the radius of the place.
      and (($9 is not null and t.trailhead is not null and st_intersects(t.trailhead, $9))
        or ($9 is null and ($1 is null
          or (t.trailhead is not null and st_dwithin(t.trailhead, $1, radius))
          or (t.trailhead is null and st_dwithin(t.path, $1, radius)))))
      -- What the index on state can answer by itself.
      and (want_state is null or t.state = want_state or t.state is null)
      and (want_state is null
        or t.state = want_state
        or (t.state is null and coalesce(s.state, apex_private.state_from_region(t.region, coalesce(t.trailhead, t.path))) = want_state))
      and ($4 is null or ($4 and s.well_known) or (not $4 and s.well_known is not true))
      and ($5 is null or ($5 = 'waterfall' and s.is_waterfall) or ($5 = 'summit' and s.is_summit) or ($5 = 'lake' and s.is_lake))
      and ($6 is null or s.effort = $6)
      and ($7 is null or t.shape = $7)
  ) x
  order by
    -- Nearest first, but short trails after the rest, and clutter after everything.
    case when not by_score then x.clutter end,
    case when not by_score then x.short end,
    case when not by_score then x.away end,
    -- A climbing route can score high, so a whole state needs this too.
    x.well_known desc,
    x.score - coalesce(x.away, 0) / point_m desc,
    x.name, x.id
  limit least(greatest(coalesce($8, 30), 1), 50);
  -- Before its trails are scored, an area can't say it has no waterfalls.
  if not found and ($5 is not null or $6 is not null) and (
    select not bool_or(exists (select 1 from apex_private.trail_search s where s.trail_id = t.id))
    from public.trails t
    where t.source = 'catalog'
      and ($1 is null
        or (t.trailhead is not null and st_dwithin(t.trailhead, $1, radius))
        or (t.trailhead is null and st_dwithin(t.path, $1, radius)))
      and (want_state is null or t.state = want_state)
  ) then
    raise exception 'trails here are not scored yet' using errcode = 'object_not_in_prerequisite_state';
  end if;
end;
$$;

revoke all on function apex_private.trails_around(geography, integer, text, boolean, text, text, text, integer, geography) from public, anon, authenticated;

-- The park whose name is the place at this exact point (find_places gives the
-- point), if that park's boundary is within 50 km of it.
create or replace function apex_private.park_at(here geography)
returns geography
language sql
stable
set search_path = public, extensions
as $$
  select pa.area
  from apex_private.park_areas pa
  where here is not null
    and st_dwithin(pa.area, here, 50000)
    and exists (
      select 1 from apex_private.notable_places p
      where p.kind = 'park' and lower(p.name) = lower(pa.name) and st_dwithin(p.point, here, 5)
    )
  order by st_distance(pa.area, here)
  limit 1;
$$;
revoke all on function apex_private.park_at(geography) from public, anon, authenticated;

create or replace function public.trails_by_place(
  lon double precision default null,
  lat double precision default null,
  radius_m integer default 64374,
  st text default null,
  known boolean default null,
  feature text default null,
  effort text default null,
  shape text default null,
  lim integer default 30
)
returns table (
  id uuid, name text, region text, tag text, well_known boolean,
  lon double precision, lat double precision, away_m double precision
)
language sql
stable
security definer
set search_path = public, extensions
set jit = off
-- Sorting a few thousand trails spills to disk with the default 2 MB.
set work_mem = '16MB'
as $$
  select a.*
  from (select case when $1 between -180 and 180 and $2 between -90 and 90
      then st_setsrid(st_makepoint($1, $2), 4326)::geography end as g) here
  cross join lateral apex_private.trails_around(
    here.g, $3, $4, $5, $6, $7, $8, $9, apex_private.park_at(here.g)
  ) a;
$$;
revoke all on function public.trails_by_place(double precision, double precision, integer, text, boolean, text, text, text, integer) from public;
grant execute on function public.trails_by_place(double precision, double precision, integer, text, boolean, text, text, text, integer) to anon, authenticated;
