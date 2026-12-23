-- Signed-out hikers can open catalog trails. `catalog_trails` was always
-- granted to them, but it read `trails_api`, which shows nothing without an
-- account, so a trail found in search or near them said "Trail not found".
-- It now reads the catalog itself: public map data with no owner. A hiker's
-- own trail is never returned here, signed in or out. Same arguments, columns
-- and 200-trail limit, so every live version keeps working. Safe to run again.
create or replace function public.catalog_trails(ids uuid[])
returns setof public.trails_api
language sql
stable
security definer
set search_path = public, extensions
as $$
  select
    t.id, t.name, t.region, t.distance_km, t.elevation_gain_m, t.peak_elevation_m,
    st_asgeojson(t.path)::jsonb,
    t.elevation_profile, t.avg_moving_time_seconds, t.created_at, t.updated_at,
    t.source, t.owner_id, t.osm_ref, t.shape,
    st_asgeojson(t.trailhead)::jsonb,
    t.state
  from public.trails t
  where t.source = 'catalog'
    and t.owner_id is null
    and t.id = any (ids[1:200]);
$$;

revoke all on function public.catalog_trails(uuid[]) from public;
grant execute on function public.catalog_trails(uuid[]) to anon, authenticated;
