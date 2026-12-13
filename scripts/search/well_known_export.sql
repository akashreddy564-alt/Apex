-- Read-only: every well-known trail, the steepest first in each state, for
-- reading in full after scoring. A climb that shouldn't be recommended goes
-- into apex_private.not_well_known (migration 050), then its state is rescored.
-- It reads the private tables, so it needs the owner's connection:
--   psql "$APEX_DB_URL" -q --csv -f scripts/search/well_known_export.sql > well-known.csv
-- steepest_km_m is the most climb or drop over exactly 1 km, worked out as in
-- apex_private.looks_like_climb. It is empty for a trail under 1 km or without
-- an elevation profile; those come last in their state, by gain per km.
\set ON_ERROR_STOP 1
set default_transaction_read_only = on;
set statement_timeout = '10min';

select s.state, t.name, t.region, t.elevation_gain_m as gain_m, round(t.distance_km::numeric, 2) as km,
  round(steep.m) as steepest_km_m, s.is_summit as summit, round(s.base_score::numeric, 2) as score, t.id
from apex_private.trail_search s
join public.trails t on t.id = s.trail_id
cross join lateral (
  select max(abs(z - (z0 + (z1 - z0) * coalesce((d - 1000 - d0) / nullif(d1 - d0, 0), 0)))) as m
  from (
    select d, z,
      last_value(d) over before as d0, last_value(z) over before as z0,
      first_value(d) over since as d1, first_value(z) over since as z1
    from (
      select (e ->> 'distance_m')::double precision as d, (e ->> 'elevation_m')::double precision as z
      from jsonb_array_elements(case when jsonb_typeof(t.elevation_profile) = 'array' then t.elevation_profile end) e
    ) points
    window before as (order by d range between unbounded preceding and 1000 preceding),
      since as (order by d range between 1000 preceding and current row)
  ) spans
) steep
where s.well_known
order by s.state nulls last, steep.m desc nulls last, t.elevation_gain_m / nullif(t.distance_km, 0) desc nulls last, t.name, t.id;
