-- Popular trails near a point, for "Popular trails near you" on Home.
--
-- Catalog trails within a radius, most hiked first: how many different Apex
-- hikers have logged or ranked each one. Only the count leaves the database,
-- never who, and only once at least 3 people have been there: a count of 1
-- or 2 could give away one person's private hike. Below that a trail counts
-- as 0 and sorts by distance, so the row is useful from day one.

create or replace function public.popular_near(
  lon double precision,
  lat double precision,
  radius_m integer default 40000,
  lim integer default 12
)
returns table (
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
set search_path = public, extensions
as $$
  with here as (
    select st_setsrid(st_makepoint(lon, lat), 4326)::geography as g
    where lon between -180 and 180 and lat between -90 and 90
  ),
  near as (
    select t.id, st_distance(coalesce(t.trailhead, t.path), here.g) as away
    from public.trails t, here
    where t.source = 'catalog'
      and st_dwithin(coalesce(t.trailhead, t.path), here.g, least(greatest(coalesce(radius_m, 40000), 1000), 80000))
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

revoke all on function public.popular_near(double precision, double precision, integer, integer) from public;
grant execute on function public.popular_near(double precision, double precision, integer, integer) to anon, authenticated;
