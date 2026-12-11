-- What Apex hikers typically did on a trail: the trail page's numbers come
-- from real hikes, never the catalog's guesses (see commit bc737e4).
--
-- Each hiker counts once (their newest hike there), so one person logging a
-- trail ten times can't set its numbers. A figure shows only once 3+ hikers
-- reported it, so no single person's hike can be read back. Hidden hikes and
-- times left blank (0) don't count.

create or replace function public.trail_hiker_stats(trail uuid)
returns table(
  hikers integer,
  distance_km numeric,
  elevation_gain_m integer,
  duration_seconds integer
)
language sql
stable
security definer
set search_path to 'public'
as $$
  with newest as (
    select distinct on (l.user_id) l.distance_km, l.elevation_gain_m, l.duration_seconds
    from public.hike_logs l
    where l.trail_id = trail and l.hidden is not true
    order by l.user_id, l.created_at desc
  )
  select
    count(*)::integer,
    case when count(distance_km) >= 3
      then round((percentile_cont(0.5) within group (order by distance_km))::numeric, 1) end,
    case when count(elevation_gain_m) >= 3
      then round(percentile_cont(0.5) within group (order by elevation_gain_m))::integer end,
    case when count(nullif(duration_seconds, 0)) >= 3
      then round(percentile_cont(0.5) within group (order by nullif(duration_seconds, 0)))::integer end
  from newest;
$$;

revoke all on function public.trail_hiker_stats(uuid) from public;
grant execute on function public.trail_hiker_stats(uuid) to anon, authenticated;
