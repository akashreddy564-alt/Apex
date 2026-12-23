-- "What you'll pass" on the trail page: named summits, waterfalls and lakes
-- beside a catalog trail, with how far along the mapped line each one is.
-- Catalog trails only, so a hiker's own route is never read. Parks are left out:
-- only one of their paths was mapped. Safe to run again.
create or replace function public.trail_sights(trail uuid)
returns table (name text, kind text, at_m integer)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select f.name, f.kind,
    round((st_linelocatepoint(t.path::geometry, f.point::geometry) * st_length(t.path))::numeric)::integer
  from public.trails t
  join apex_private.feature_points f
    on f.name <> ''
    and st_dwithin(f.point, t.path, 250)
    and st_distance(f.point, t.path) <= case f.kind when 'summit' then 50 when 'waterfall' then 150 else 250 end
  where t.id = trail
    and t.source = 'catalog'
    and coalesce(t.osm_ref, '') not like 'park/%'
  order by 3
  limit 24;
$$;

revoke all on function public.trail_sights(uuid) from public;
grant execute on function public.trail_sights(uuid) to anon, authenticated;
