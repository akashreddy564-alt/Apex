-- A trail someone adds from a recording starts where they parked, or at home.
-- Before this, anyone allowed to see that trail (friends, people who hiked or
-- ranked it) read its whole line and exact start from `trails` or `trails_api`.
--
-- Now:
-- - `trails` itself shows only catalog trails and your own.
-- - `trails_api` still lists every trail you may see, but someone else's own
--   trail comes without its first and last 300 m (trim_route, as in the feed),
--   and its trailhead is where that shortened line starts.
-- The live app reads friends' trails through trails_api, so it keeps working
-- unchanged. Safe to run more than once.

drop policy if exists trails_select_catalog_own_or_friend on public.trails;
drop policy if exists trails_select_catalog_or_own on public.trails;
create policy trails_select_catalog_or_own on public.trails
  for select to authenticated
  using (owner_id is null or owner_id = (select auth.uid()));

-- Owned by postgres and not security_invoker, so it reads past the narrower
-- policy above; the where clause is the old policy, so nobody sees a trail
-- they couldn't before.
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

-- Signed out still reads nothing (auth.uid() is null), as before.
grant select on public.trails_api to anon, authenticated;
