-- 1. A past hike logged without a time (the time wheel is optional and starts
--    at 0:00) was refused by `duration_seconds > 0`, so it never reached the
--    server and the phone retried it on every sync. 0 now means "time not given".
alter table public.hike_logs drop constraint if exists hike_logs_duration_seconds_check;
alter table public.hike_logs
  add constraint hike_logs_duration_seconds_check check (duration_seconds >= 0);

-- 2. catalog_near and popular_near tested distance on coalesce(path, trailhead),
--    which no index covers: every call scanned all ~70k trail lines and many hit
--    the statement timeout (500s on Home's nearby and popular rows). The same
--    test split per column lets both GiST indexes answer it.

create or replace function public.catalog_near(
  lon double precision,
  lat double precision,
  radius_m integer default 600,
  lim integer default 20
)
returns setof public.trails_api
language sql
stable
security definer
set search_path to 'public', 'extensions'
as $$
  with here as (
    select
      st_setsrid(st_makepoint(lon, lat), 4326)::geography as g,
      least(greatest(coalesce(radius_m, 600), 50), 5000) as r
    where lon between -180 and 180 and lat between -90 and 90
  )
  select v.*
  from public.trails t
  cross join here
  join public.trails_api v on v.id = t.id
  where t.source = 'catalog'
    and (
      (t.path is not null and st_dwithin(t.path, here.g, here.r))
      or (t.path is null and st_dwithin(t.trailhead, here.g, here.r))
    )
  order by st_distance(coalesce(t.trailhead, t.path), here.g)
  limit least(greatest(coalesce(lim, 20), 1), 50);
$$;

create or replace function public.popular_near(
  lon double precision,
  lat double precision,
  radius_m integer default 40000,
  lim integer default 12
)
returns table(
  id uuid,
  name text,
  region text,
  distance_km numeric,
  elevation_gain_m integer,
  path jsonb,
  trailhead jsonb,
  hikers integer
)
language sql
stable
security definer
set search_path to 'public', 'extensions'
as $$
  with here as (
    select
      st_setsrid(st_makepoint(lon, lat), 4326)::geography as g,
      least(greatest(coalesce(radius_m, 40000), 1000), 80000) as r
    where lon between -180 and 180 and lat between -90 and 90
  ),
  near as (
    select t.id, st_distance(coalesce(t.trailhead, t.path), here.g) as away
    from public.trails t, here
    where t.source = 'catalog'
      and (
        (t.trailhead is not null and st_dwithin(t.trailhead, here.g, here.r))
        or (t.trailhead is null and st_dwithin(t.path, here.g, here.r))
      )
    order by away
    limit 400
  ),
  counted as (
    select n.id, n.away, (
      select count(distinct u.user_id)::integer
      from (
        select l.user_id from public.hike_logs l where l.trail_id = n.id
        union
        select r.user_id from public.trail_rankings r where r.trail_id = n.id
      ) u
    ) as hikers
    from near n
  )
  select v.id, v.name, v.region, v.distance_km, v.elevation_gain_m, v.path, v.trailhead,
    case when c.hikers >= 3 then c.hikers else 0 end as hikers
  from counted c
  join public.trails_api v on v.id = c.id
  order by (case when c.hikers >= 3 then c.hikers else 0 end) desc, c.away asc
  limit least(greatest(coalesce(lim, 12), 1), 30);
$$;
