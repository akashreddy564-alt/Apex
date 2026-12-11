-- What Apex hikers typically did on a trail: the trail page's numbers come
-- from real hikes, never the catalog's guesses (see commit bc737e4).
--
-- Privacy rules, so no one hiker's numbers can be read back:
-- - Catalog trails only. A hiker's own trails (owner_id set) never answer,
--   whatever their sharing.
-- - Signed-in callers only, and the caller's own hikes never count, so a
--   caller can't steer the median with their own logs.
-- - Hikers blocked either way don't count. Hidden hikes and times left blank
--   (0) don't count either.
-- - Each hiker counts once (their newest hike there).
-- - Nothing at all, not even the count, until 5+ other hikers have hiked it.
--   Each figure needs 5+ reports, and figures are rounded coarsely (0.5 km,
--   25 m, 15 min).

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
    select distinct on (l.user_id) l.distance_km, l.elevation_gain_m, nullif(l.duration_seconds, 0) as duration_seconds
    from public.hike_logs l
    join public.trails t on t.id = l.trail_id and t.owner_id is null
    where l.trail_id = trail
      and auth.uid() is not null
      and l.user_id <> auth.uid()
      and l.hidden is not true
      and not public.is_blocked_between(auth.uid(), l.user_id)
    order by l.user_id, l.created_at desc
  ),
  agg as (
    select
      count(*)::integer as hikers,
      case when count(distance_km) >= 5
        then round((percentile_cont(0.5) within group (order by distance_km))::numeric * 2) / 2 end as distance_km,
      case when count(elevation_gain_m) >= 5
        then (round(percentile_cont(0.5) within group (order by elevation_gain_m) / 25) * 25)::integer end as elevation_gain_m,
      case when count(duration_seconds) >= 5
        then (round(percentile_cont(0.5) within group (order by duration_seconds) / 900) * 900)::integer end as duration_seconds
    from newest
  )
  select * from agg where hikers >= 5;
$$;

revoke all on function public.trail_hiker_stats(uuid) from public;
revoke all on function public.trail_hiker_stats(uuid) from anon;
grant execute on function public.trail_hiker_stats(uuid) to authenticated;
