-- ONLY if phones stop syncing after 066. This CHANGES the database: it puts
-- back the two views phones read, exactly as they were before 066 (052 and
-- earlier; checked against the live database on December 26, 2026).
--
-- Phones then read imported hikes too. If anyone has imported by then, take
-- the import page down first, or a big import can crowd out real hikes.
-- can_read_trail keeps its 066 version on purpose: the old one would let
-- friends read the names of imported trails.
begin;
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
from public.hike_logs;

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
  and (t.owner_id is null or t.owner_id = (select auth.uid()) or public.can_read_trail(t.id));
commit;
